"""Verify the human-readable dictionary against a fresh SQLite database."""

import json
import sqlite3
import unittest
from collections import defaultdict
from pathlib import Path

from backend.local_contract import DAY_MS

SPECS = Path(__file__).resolve().parents[1] / "docs" / "specs"


def rows_after(heading):
    text = (SPECS / "B2_DATA_DICTIONARY.md").read_text(encoding="utf8")
    section = text.split("## " + heading, 1)[1].split("\n## ", 1)[0]
    for row in section.split("|---", 1)[1].splitlines()[1:]:
        if row.startswith("|"):
            yield tuple(cell.strip() for cell in row.strip("|").split("|"))


class Dictionary(unittest.TestCase):
    def test_retention_defaults(self):
        policy = json.loads(
            (SPECS / "B2_RETENTION_DEFAULTS.json").read_text(encoding="utf8")
        )
        self.assertEqual(policy["version"], 1)
        self.assertEqual(policy["scope"], "installation")
        self.assertIs(policy["automaticDeletion"], False)
        self.assertIs(policy["reviewRequired"], True)
        self.assertEqual(
            policy["defaults"],
            {
                "closedRepair": {"years": 10},
                "maintenanceHistory": {"until": "equipment_end_of_life"},
                "linkedPhoto": {"years": 5},
                "draftPhoto": {"hours": 24},
                "requestRetry": {"hours": 24},
                "activityLog": {"years": 3},
                "backup": {"days": 30},
            },
        )
        for key in ("draftPhoto", "requestRetry"):
            self.assertEqual(policy["defaults"][key]["hours"] * 3_600_000, DAY_MS)

    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.executescript((SPECS / "B2_SCHEMA.sql").read_text(encoding="utf8"))
        self.tables = [
            name
            for (name,) in self.db.execute(
                "SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'"
            )
        ]
        self.assertEqual(self.db.execute("PRAGMA foreign_keys").fetchone(), (1,))

    def test_columns_and_keys(self):
        actual = []
        for table in self.tables:
            for name, dtype, required, pk in self.db.execute(
                'SELECT name, type, "notnull", pk FROM pragma_table_info(?) ORDER BY cid',
                (table,),
            ):
                actual.append(
                    (
                        table,
                        name,
                        dtype if required else dtype + "?",
                        f"PK{pk}" if pk else "–",
                    )
                )
        expected = []
        for table, name, dtype, pk, description in rows_after("Các trường"):
            self.assertTrue(description, (table, name))
            expected.append((table, name, dtype, pk))
        self.assertCountEqual(actual, expected)
        self.assertEqual({row[0] for row in expected}, set(self.tables))

    def test_foreign_keys(self):
        actual = []
        for table in self.tables:
            groups = defaultdict(list)
            for group, target, source, field in self.db.execute(
                'SELECT id, "table", "from", "to" FROM pragma_foreign_key_list(?) ORDER BY id, seq',
                (table,),
            ):
                groups[group, target].append((source, field))
            for (_, target), pairs in groups.items():
                source, dest = zip(*pairs)
                # REFERENCES site without a column list targets its ordered primary key.
                if all(name is None for name in dest):
                    dest = tuple(
                        name
                        for (name,) in self.db.execute(
                            "SELECT name FROM pragma_table_info(?) WHERE pk>0 ORDER BY pk",
                            (target,),
                        )
                    )
                self.assertEqual(len(source), len(dest))
                actual.append((table, ",".join(source), target, ",".join(dest)))
        self.assertCountEqual(actual, list(rows_after("Liên kết bắt buộc")))

    def test_unique_scopes(self):
        actual = []
        for table in self.tables:
            for name, partial in self.db.execute(
                'SELECT name, partial FROM pragma_index_list(?) WHERE "unique"=1 AND origin != ?',
                (table, "pk"),
            ):
                self.assertFalse(partial, (table, name))
                fields = tuple(
                    col
                    for (col,) in self.db.execute(
                        "SELECT name FROM pragma_index_info(?) ORDER BY seqno", (name,)
                    )
                )
                actual.append((table, ",".join(fields)))
        self.assertCountEqual(actual, list(rows_after("Ràng buộc duy nhất")))

    def test_history_survives_retirement_and_access_revocation(self):
        self.db.executescript("""
            INSERT INTO site VALUES ('A','Sample');
            INSERT INTO member VALUES ('A','O','001','OPERATOR',1);
            INSERT INTO equipment VALUES ('A','X','001','ACTIVE');
            INSERT INTO operator_equipment VALUES ('A','O','X');
            INSERT INTO repair VALUES ('A','P','X','O',NULL,'Sample','REPORTED',1,100,NULL,NULL);
            INSERT INTO event VALUES ('A','P',1,'O','REPORT',100);
            DELETE FROM operator_equipment;
            UPDATE equipment SET lifecycle='RETIRED';
            UPDATE member SET active=0;
        """)
        for statement in (
            "UPDATE event SET occurred_ms=200",
            "DELETE FROM event",
            "DELETE FROM repair",
            "DELETE FROM equipment",
            "DELETE FROM member",
            "DELETE FROM site",
        ):
            with (
                self.subTest(statement=statement),
                self.assertRaises(sqlite3.IntegrityError),
            ):
                self.db.execute(statement)
        self.assertEqual(
            self.db.execute("SELECT * FROM event").fetchall(),
            [("A", "P", 1, "O", "REPORT", 100)],
        )
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(), [])
