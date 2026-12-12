"""Run on the pinned V2 copy only. Every check starts from a fresh in-memory DB."""

import hashlib
import json
import sqlite3
import unittest
from pathlib import Path
from zipfile import ZipFile

from backend.local_contract import DAY_MS, write
from docs.specs.B2_mapping import instant, location, record_snapshot

DOCS = Path(__file__).resolve().parents[1] / "docs"
ZIP = DOCS / "reviews/B2/H2-V1-20261212-01-draft.2.zip"


class Mapping(unittest.TestCase):
    def setUp(self):
        self.assertEqual(
            hashlib.sha256(ZIP.read_bytes()).hexdigest(),
            "948f4be0ec2e1ccae48e4b9269d1f1de8712f1eff2b61ea23d2d6f455e73bc26",
        )
        with ZipFile(ZIP) as z:
            sample = json.loads(z.read("sample.json"))
        self.assertEqual(sample["version"], "0.1.0-draft.2")
        self.tables = {
            name: [dict(zip(t["header"], row, strict=True)) for row in t["rows"]]
            for name, t in sample["tables"].items()
        }
        self.db = db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.row_factory = sqlite3.Row
        for filename in ("B2_SCHEMA.sql", "B2_SOURCE_MAPPING.sql"):
            db.executescript((DOCS / "specs" / filename).read_text(encoding="utf8"))
        db.executescript("""
            INSERT INTO site VALUES ('A','Alpha'),('B','Beta');
            INSERT INTO h2_site VALUES ('S-A','A'),('S-B','B');
            INSERT INTO member VALUES ('A','O','01','OPERATOR',1),('A','M','02','MANAGER',1),('A','T','03','TECH',1);
            INSERT INTO equipment VALUES ('A','X','001','ACTIVE'),('A','Y','002','ACTIVE'),('B','Z','002','ACTIVE');
            INSERT INTO operator_equipment VALUES ('A','O','X'),('A','O','Y');
            INSERT INTO h2_asset VALUES ('PT-01','A','X'),('PT-02','A','Y'),('PT-02','B','Z');
        """)
        with db:
            for a in reversed(self.tables["assignment"]):
                db.execute(
                    "INSERT INTO h2_assignment VALUES (?,?,?,?,?)",
                    (
                        a["asset_id"],
                        a["site_id"],
                        db.execute(
                            "SELECT site FROM h2_site WHERE source_site=?",
                            (a["site_id"],),
                        ).fetchone()[0],
                        instant(a["valid_from"]),
                        instant(a["valid_to"]),
                    ),
                )
        self.boundary = instant("2026-01-03T00:00:00+07:00")

    def copies(self, key):
        row = next(r for r in self.tables["repair"] if r["repair_id"] == key)
        return [
            (row.copy(), o.copy())
            for o in self.tables["origin"]
            if o["repair_id"] == key
        ]

    def local_ticket(self, source, *, close=True):
        opened = instant(source["start_at"])
        _, site, unit = location(self.db, source["asset_id"], opened)
        with self.db:
            _, created = write(
                self.db,
                (site, "O", "OPERATOR"),
                "/v1/repairs",
                source["repair_id"],
                {"equipmentId": unit, "description": "Test"},
                opened,
                DAY_MS,
            )
            ticket = created["id"]
            if close:
                for actor, role, action, body, at in (
                    (
                        "M",
                        "MANAGER",
                        "assign",
                        {"assignee": "T", "version": 1},
                        opened + 1,
                    ),
                    (
                        "T",
                        "TECH",
                        "close",
                        {"work": "Done", "version": 2},
                        instant(source["end_at"] or "2026-01-02T11:00:00+07:00"),
                    ),
                ):
                    write(
                        self.db,
                        (site, actor, role),
                        f"/v1/repairs/{ticket}/{action}",
                        source["repair_id"],
                        body,
                        at,
                        DAY_MS,
                    )
        return ticket

    def counts(self):
        return tuple(
            self.db.execute(f"SELECT count(*) FROM {name}").fetchone()[0]
            for name in ("h2_ticket", "h2_revision", "h2_origin")
        )

    def test_transfer_boundary_and_return(self):
        before = ("S-A", "A", "Y")
        after = ("S-B", "B", "Z")
        self.assertEqual(tuple(location(self.db, "PT-02", self.boundary - 1)), before)
        for delta in (0, 1):
            self.assertEqual(
                tuple(location(self.db, "PT-02", self.boundary + delta)), after
            )
        self.assertIsNone(location(self.db, "PT-02", 0))
        self.assertIsNone(location(self.db, "pt-02", self.boundary))
        self.assertIsNone(location(self.db, "002", self.boundary))
        # Independent asset, adjacent periods and a deliberate gap.
        self.db.executescript("""
        INSERT INTO equipment VALUES ('A','R','003','ACTIVE'),('B','S','003','ACTIVE');
        INSERT INTO h2_asset VALUES ('PT-03','A','R'),('PT-03','B','S');
        INSERT INTO h2_assignment VALUES ('PT-03','S-A','A',10,20),('PT-03','S-B','B',20,30),('PT-03','S-A','A',40,NULL);
        """)
        self.assertIsNone(location(self.db, "PT-03", 30))
        self.assertEqual(location(self.db, "PT-03", 40)["equipment"], "R")

    def test_invalid_windows_and_rewrites(self):
        for start, end in [
            (1, 1),
            (4, 2),
            (self.boundary - 1, self.boundary + 1),
            (self.boundary + 1, None),
            (0, None),
        ]:
            with (
                self.subTest(start=start, end=end),
                self.assertRaises(sqlite3.IntegrityError),
            ):
                self.db.execute(
                    "INSERT INTO h2_assignment VALUES ('PT-02','S-A','A',?,?)",
                    (start, end),
                )
        for sql in (
            "UPDATE h2_assignment SET valid_to_ms=NULL",
            "DELETE FROM h2_assignment",
            "INSERT OR REPLACE INTO h2_asset VALUES ('PT-01','A','Y')",
            "INSERT INTO h2_assignment VALUES ('PT-01','S-B','A',1,2)",
        ):
            with self.subTest(sql=sql), self.assertRaises(sqlite3.IntegrityError):
                self.db.execute(sql)
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_duplicate_origins_and_replay(self):
        copies = self.copies("REP-01")
        ticket = self.local_ticket(copies[0][0])
        record_snapshot(self.db, copies, "A", ticket, 3)
        record_snapshot(self.db, copies[::-1], "A", ticket, 3)
        self.assertEqual(self.counts(), (1, 1, 2))
        self.assertEqual(
            {
                tuple(r)
                for r in self.db.execute(
                    "SELECT store,source_key,source_year,batch FROM h2_origin"
                )
            },
            {("MAIN", "M-01", 2025, "B-01"), ("YEAR", "Y-01", 2025, "B-01")},
        )
        self.assertEqual(
            tuple(
                self.db.execute(
                    "SELECT source_revision,local_version FROM h2_revision"
                ).fetchone()
            ),
            (2, 3),
        )
        with self.assertRaisesRegex(ValueError, "REVISION_CONFLICT"):
            record_snapshot(self.db, copies, "A", ticket, 2)
        copies[0][0]["end_at"] = "2026-01-01T04:00:00+07:00"
        with self.assertRaisesRegex(ValueError, "CONTENT_CONFLICT"):
            record_snapshot(self.db, copies[:1], "A", ticket, 3)

    def test_t05c_source_stays_independent(self):
        copies = self.copies("REP-02")
        ticket = self.local_ticket(copies[0][0])
        record_snapshot(self.db, copies, "A", ticket, 3)
        self.assertEqual(
            tuple(
                self.db.execute(
                    "SELECT source_revision,local_version,site,ticket FROM h2_revision"
                ).fetchone()
            ),
            (1, 3, "A", ticket),
        )
        self.assertEqual(
            tuple(location(self.db, "PT-02", self.boundary)), ("S-B", "B", "Z")
        )
        self.assertEqual(
            self.db.execute(
                "SELECT count(*) FROM operator_equipment WHERE site='B'"
            ).fetchone()[0],
            0,
        )
        with self.assertRaisesRegex(ValueError, "TARGET_CONFLICT"):
            record_snapshot(self.db, copies, "B", ticket, 3)
        self.assertEqual(self.counts(), (1, 1, 1))

    def test_rollback_conflicts_and_unknown_revision(self):
        copies = self.copies("REP-01")
        ticket = self.local_ticket(copies[0][0], close=False)
        with self.assertRaises(sqlite3.IntegrityError):
            record_snapshot(self.db, copies, "A", ticket, 3)
        self.assertEqual(self.counts(), (0, 0, 0))
        copies[1][0]["end_at"] = "2026-01-01T04:00:00+07:00"
        for order in (copies, copies[::-1]):
            with self.assertRaisesRegex(ValueError, "CONTENT_CONFLICT"):
                record_snapshot(self.db, order, "A", ticket, 1)
            self.assertEqual(self.counts(), (0, 0, 0))
        copies = self.copies("REP-01")
        copies[1][1]["source_year"] = 2026
        with self.assertRaisesRegex(sqlite3.IntegrityError, "BAD_SOURCE_YEAR"):
            record_snapshot(self.db, copies, "A", ticket, 1)
        self.assertEqual(self.counts(), (0, 0, 0))

    def test_origin_collision_and_wrong_equipment(self):
        a = self.copies("REP-01")
        b = self.copies("REP-02")
        first = self.local_ticket(a[0][0])
        second = self.local_ticket(b[0][0])
        with self.assertRaisesRegex(sqlite3.IntegrityError, "NO_MATCH_AT_OPEN"):
            record_snapshot(self.db, b, "A", first, 3)
        record_snapshot(self.db, a, "A", first, 3)
        b[0][1].update(store="MAIN", source_key="M-01")
        with self.assertRaisesRegex(ValueError, "ORIGIN_CONFLICT"):
            record_snapshot(self.db, b, "A", second, 3)
        self.assertEqual(self.counts(), (1, 1, 2))
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_local_year_and_exact_text_key(self):
        copies = self.copies("REP-01")
        for row, origin in copies:
            row.update(repair_id="0001", start_at="2026-01-01T00:15:00+07:00")
            origin.update(repair_id="0001", source_year=2025)
        ticket = self.local_ticket(copies[0][0])
        self.db.execute("INSERT INTO site VALUES ('C','Pending')")
        with self.assertRaisesRegex(sqlite3.IntegrityError, "BAD_SOURCE_YEAR"):
            record_snapshot(self.db, copies, "A", ticket, 3)
        self.assertEqual(self.counts(), (0, 0, 0))
        for _, origin in copies:
            origin["source_year"] = 2026
        record_snapshot(self.db, copies, "A", ticket, 3)
        self.assertEqual(
            self.db.execute("SELECT source_id FROM h2_ticket").fetchone()[0], "0001"
        )
        self.assertTrue(self.db.in_transaction)
        self.assertIsNotNone(
            self.db.execute("SELECT id FROM site WHERE id='C'").fetchone()
        )
        self.db.rollback()
        self.assertEqual(self.counts(), (0, 0, 0))

    def test_each_opening_coordinate_is_required(self):
        copies = self.copies("REP-02")
        ticket = self.local_ticket(copies[0][0])
        for field, value in (
            ("asset_id", "PT-01"),
            ("site_id", "S-B"),
            ("start_at", "2026-01-02T09:17:00+07:00"),
        ):
            changed = self.copies("REP-02")
            changed[0][0][field] = value
            with (
                self.subTest(field=field),
                self.assertRaisesRegex(sqlite3.IntegrityError, "NO_MATCH_AT_OPEN"),
            ):
                record_snapshot(self.db, changed, "A", ticket, 3)
            self.assertEqual(self.counts(), (0, 0, 0))
