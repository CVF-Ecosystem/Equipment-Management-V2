"""Offline synthetic HTTP integration. Run from repository root with unittest discover."""

import json
import re
import sqlite3
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

from jsonschema import Draft202012Validator

from backend.local_contract import fixture

ROOT = Path(__file__).resolve().parents[1]
API = json.loads((ROOT / "docs/specs/B2_OPENAPI.json").read_text(encoding="utf8"))


class Contract(unittest.TestCase):
    def setUp(self):
        runtime = ROOT / ".cvf/runtime"
        runtime.mkdir(exist_ok=True, parents=True)
        temp = TemporaryDirectory(dir=runtime)
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "b2.sqlite"
        self.sessions = {"Bearer " + x: ("A", x) for x in ["O", "M", "T", "U", "D"]}
        self.sessions["Bearer B"] = ("B", "M")
        with closing(sqlite3.connect(self.path)) as db:
            db.executescript(
                (ROOT / "docs/specs/B2_SCHEMA.sql").read_text(encoding="utf8")
            )
            db.executescript("""
            INSERT INTO site VALUES ('A','Alpha'),('B','Beta');
            INSERT INTO equipment VALUES ('A','X','01','ACTIVE'),('A','Y','02','ACTIVE'),('B','Z','01','ACTIVE');
            INSERT INTO member VALUES ('A','O','1','OPERATOR',1),('A','M','2','MANAGER',1),
            ('A','T','3','TECH',1),('A','U','4','TECH',1),('A','D','5','TECH',0),
            ('B','M','2','MANAGER',1);
            INSERT INTO operator_equipment VALUES ('A','O','X');
            """)
        self.body = {"equipmentId": "X", "description": "Rò dầu"}

    def call(self, actor, path, expected, body=None, key=None, *, with_status=False):
        headers = {
            "Authorization": "Bearer " + actor,
            "Content-Type": "application/json",
        }
        if key is not None:
            headers["Idempotency-Key"] = key
        with closing(HTTPConnection("127.0.0.1", self.port, timeout=5)) as client:
            client.request(
                "GET" if body is None else "POST",
                "/v1/" + path,
                json.dumps(body) if body is not None else None,
                headers,
            )
            response = client.getresponse()
            self.assertEqual(response.headers.get_content_type(), "application/json")
            result = json.loads(response.read())
            self.assertIn(
                response.status,
                expected if isinstance(expected, tuple) else [expected],
                result,
            )
            if response.status >= 400:
                self.assertEqual(set(result), {"code", "message", "requestId"})
            if path != "test/photo-metadata":
                route = re.sub(
                    r"^/(equipment|repairs)/[^/]+/",
                    r"/\1/{id}/",
                    "/" + path.partition("?")[0],
                )
                operation = API["paths"][route]["get" if body is None else "post"]
                schema = operation["responses"][str(response.status)]["content"][
                    "application/json"
                ]["schema"]
                validator = Draft202012Validator(
                    {"components": API["components"], **schema}
                )
                validator.validate(result)
                if body is not None and response.status < 300:
                    request = operation["requestBody"]["content"]["application/json"]
                    validator.evolve(schema=request["schema"]).validate(body)
            return (response.status, result) if with_status else result

    def test_unexpected_queries_do_not_write(self):
        with fixture(self.path, self.sessions) as self.port:
            for path in (
                "session",
                "reports/summary",
                "equipment",
                "equipment/X/repairs",
            ):
                with self.subTest(path=path):
                    self.call("M", path + "?site=B", 400)

            def checked_write(actor, path, data, key, status):
                with self.subTest(path=path):
                    self.call(actor, path + "?site=B", 400, data, key)
                return self.call(actor, path, status, data, key)

            ticket = checked_write("O", "repairs", self.body, "create", 201)
            base = "repairs/" + ticket["id"]
            checked_write(
                "M", base + "/assign", {"version": 1, "assignee": "T"}, "assign", 200
            )
            checked_write(
                "T", base + "/close", {"version": 2, "work": "Done"}, "close", 200
            )
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(
                db.execute("SELECT site,version FROM repair").fetchall(), [("A", 3)]
            )
            for table in ("event", "request_result"):
                self.assertEqual(
                    db.execute(f"SELECT count(*) FROM {table}").fetchone(), (3,)
                )

    def test_id_contract_and_path_boundaries(self):
        maximum = "A_9-" * 20
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("INSERT INTO equipment VALUES ('A',?,'03','ACTIVE')", (maximum,))
        with fixture(self.path, self.sessions) as self.port:
            for route, actor, body in (
                ("/equipment/{id}/repairs", "M", None),
                ("/repairs/{id}/assign", "M", {"version": 1, "assignee": "T"}),
                ("/repairs/{id}/close", "T", {"version": 2, "work": "OK"}),
            ):
                operation = API["paths"][route]["get" if body is None else "post"]
                (param,) = [p for p in operation["parameters"] if p["in"] == "path"]
                self.assertTrue(param["required"])
                schema = Draft202012Validator(
                    {"components": API["components"], **param["schema"]}
                )
                for value, valid in (
                    ("X", True),
                    (maximum, True),
                    (maximum + "x", False),
                    ("a.b", False),
                    ("a b", False),
                    ("", False),
                ):
                    with self.subTest(route=route, value=value):
                        self.assertEqual(schema.is_valid(value), valid)
                    if not value:
                        continue
                    path = route[1:].replace("{id}", value.replace(" ", "%20"))
                    expected = (200 if body is None else 404) if valid else 400
                    with self.subTest(path=path):
                        self.call(
                            actor, path, expected, body, "check" if body else None
                        )

    def test_request_envelope(self):
        payload = json.dumps(self.body, ensure_ascii=False).encode("utf8")

        def submit(expected, raw, *, content_type="application/json", duplicate=False):
            with closing(HTTPConnection("127.0.0.1", self.port, timeout=5)) as client:
                client.putrequest("POST", "/v1/repairs")
                client.putheader("Authorization", "Bearer O")
                client.putheader("Content-Type", content_type)
                client.putheader("Content-Length", str(len(raw)))
                client.putheader("Idempotency-Key", "once")
                if duplicate:
                    client.putheader("idempotency-key", "other")
                client.endheaders(raw)
                response = client.getresponse()
                result = json.loads(response.read())
                self.assertEqual(response.status, expected, result)
                if expected >= 400:
                    Draft202012Validator(
                        API["components"]["schemas"]["Error"]
                    ).validate(result)
                return result

        with fixture(self.path, self.sessions) as self.port:
            submit(400, payload, duplicate=True)
            submit(415, payload, content_type="text/plain")
            submit(400, b"{")
            submit(413, payload.ljust(16385))
            with closing(sqlite3.connect(self.path)) as db:
                for table in ("repair", "request_result", "event"):
                    self.assertEqual(
                        db.execute(f"SELECT count(*) FROM {table}").fetchone(), (0,)
                    )
            ticket = submit(
                201,
                payload.ljust(16384),
                content_type="application/json; charset=utf-8",
            )
            self.assertEqual(submit(200, payload), ticket)
            self.assertEqual(self.call("M", "reports/summary", 200)["open"], 1)

    def test_body_identifier_contract(self):
        schemas = API["components"]["schemas"]
        with fixture(self.path, self.sessions) as self.port:
            ticket = self.call("O", "repairs", 201, self.body, "original")
            assign = "repairs/" + ticket["id"] + "/assign"
            for value in ("", "a.b", "a b", "x" * 81, "mã"):
                for schema, actor, path, data in (
                    ("Report", "O", "repairs", dict(self.body, equipmentId=value)),
                    ("Report", "O", "repairs", dict(self.body, attachmentIds=[value])),
                    ("Assign", "M", assign, {"version": 1, "assignee": value}),
                ):
                    with self.subTest(schema=schema, data=data):
                        self.assertFalse(
                            Draft202012Validator(schemas[schema]).is_valid(data)
                        )
                        self.call(actor, path, 400, data, "retry")
            self.call("M", assign, 200, {"version": 1, "assignee": "T"}, "retry")
            self.call("O", "repairs", 201, self.body, "retry")

    def test_retry_key_contract(self):
        valid = ["a", "Az_9-" * 16]
        invalid = ["", "x" * 81, "report.1", "a b", "mã"]
        routes = {route for route, item in API["paths"].items() if "post" in item}
        self.assertEqual(
            routes,
            {"/photos", "/repairs", "/repairs/{id}/assign", "/repairs/{id}/close"},
        )
        for route in routes:
            params = API["paths"][route]["post"]["parameters"]
            (header,) = [p for p in params if p["name"] == "Idempotency-Key"]
            self.assertEqual(header["in"], "header")
            self.assertTrue(header["required"])
            schema = Draft202012Validator(
                {"components": API["components"], **header["schema"]}
            )
            for key in valid + invalid:
                with self.subTest(route=route, key=key):
                    self.assertEqual(schema.is_valid(key), key in valid)

        def exercise(actor, path, body, created):
            for key in [None, *invalid]:
                with self.subTest(path=path, key=key):
                    self.call(actor, path, 400, body, key)
            result = self.call(actor, path, created, body, accepted)
            self.assertEqual(self.call(actor, path, 200, body, accepted), result)
            return result

        with fixture(self.path, self.sessions) as self.port:
            for accepted in valid:
                photo = exercise("O", "test/photo-metadata", {"digest": "a" * 64}, 201)
                report = exercise(
                    "O", "repairs", dict(self.body, attachmentIds=[photo["id"]]), 201
                )
                path = "repairs/" + report["id"]
                exercise("M", path + "/assign", {"version": 1, "assignee": "T"}, 200)
                exercise("T", path + "/close", {"version": 2, "work": "Done"}, 200)
            self.assertEqual(
                self.call("M", "reports/summary", 200), {"open": 0, "closed": 2}
            )

    def test_parallel_reports(self):
        with fixture(self.path, self.sessions) as self.port:

            def pair(keys, expected):
                barrier = Barrier(2)

                def submit(key):
                    barrier.wait(timeout=5)
                    return self.call(
                        "O", "repairs", expected, self.body, key, with_status=True
                    )

                with ThreadPoolExecutor(2) as pool:
                    statuses, reports = zip(*pool.map(submit, keys))
                self.assertCountEqual(statuses, expected)
                return reports

            first, retry = pair(["same", "same"], (200, 201))
            self.assertEqual(first, retry)
            one, two = pair(["task", "TASK"], (201, 201))
            self.assertEqual(len({r["id"] for r in (first, one, two)}), 3)
        with fixture(self.path, self.sessions) as self.port:
            for key, original in [("same", first), ("task", one), ("TASK", two)]:
                self.assertEqual(
                    self.call("O", "repairs", 200, self.body, key), original
                )
        with closing(sqlite3.connect(self.path)) as db:
            for table in ("repair", "event", "request_result"):
                self.assertEqual(
                    db.execute(f"SELECT count(*) FROM {table}").fetchone(), (3,)
                )

    def test_retry_window_after_restore(self):
        day = 86_400_000
        start = 1_800_000_000_000
        now = start
        stage = "test/photo-metadata"
        photo = {"digest": "a" * 64}
        with fixture(
            self.path, self.sessions, retry_window_ms=day, clock_ms=lambda: now
        ) as self.port:
            draft = self.call("O", stage, 201, photo, "draft")
            linked = self.call("O", stage, 201, photo, "linked")
            now += 100
            fresh = self.call("O", stage, 201, photo, "fresh")
            body = dict(self.body, attachmentIds=[linked["id"]])
            report = self.call("O", "repairs", 201, body, "ticket")
            now = start + day - 1
            self.assertEqual(self.call("O", stage, 200, photo, "draft"), draft)

        restored = self.path.with_name("window.sqlite")
        with (
            closing(sqlite3.connect(self.path)) as db,
            closing(sqlite3.connect(restored)) as target,
        ):
            db.backup(target)
        # No window configured after recovery. Original absolute deadlines still apply.
        with fixture(
            restored, self.sessions, retry_window_ms=None, clock_ms=lambda: now
        ) as self.port:
            for delta in (0, 1):
                now = start + day + delta
                error = self.call("O", stage, 409, photo, "draft")
                self.assertEqual(error["code"], "RETRY_EXPIRED")
                mixed = dict(self.body, attachmentIds=[fresh["id"], draft["id"]])
                error = self.call("O", "repairs", 409, mixed, "mixed")
                self.assertEqual(error["code"], "PHOTO_UNAVAILABLE")
            now = start + day + 99
            self.assertEqual(self.call("O", "repairs", 200, body, "ticket"), report)
            for delta in (100, 101):
                now = start + day + delta
                error = self.call("O", "repairs", 409, body, "ticket")
                self.assertEqual(error["code"], "RETRY_EXPIRED")
            self.assertEqual(
                self.call("O", "equipment/X/repairs", 200)["items"], [report]
            )
            self.call(
                "O", "repairs", 409, dict(self.body, description="Changed"), "ticket"
            )
        with closing(sqlite3.connect(restored)) as db:
            self.assertEqual(
                dict(db.execute("SELECT id,repair_id FROM photo")),
                {draft["id"]: None, fresh["id"]: None, linked["id"]: report["id"]},
            )
            for table in ("repair", "event", "request_result"):
                self.assertEqual(
                    db.execute(f"SELECT count(*) FROM {table}").fetchone(), (1,)
                )
            self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_retry_window_config(self):
        for value in (0, -1, True, 1.5, "24h", 2**63):
            with (
                self.subTest(value=value),
                self.assertRaises(ValueError),
                fixture(self.path, self.sessions, retry_window_ms=value),
            ):
                self.fail("Invalid window accepted")

    def test_each_operation_has_its_own_deadline(self):
        now = 0
        with fixture(
            self.path, self.sessions, retry_window_ms=100, clock_ms=lambda: now
        ) as self.port:
            photo = self.call(
                "O", "test/photo-metadata", 201, {"digest": "a" * 64}, "k"
            )
            now = 99
            body = dict(self.body, attachmentIds=[photo["id"]])
            report = self.call("O", "repairs", 201, body, "k")
            path = "repairs/" + report["id"]
            now = 110
            assign = {"version": 1, "assignee": "T"}
            assigned = self.call("M", path + "/assign", 200, assign, "k")
            now = 120
            close = {"version": 2, "work": "Done"}
            closed = self.call("T", path + "/close", 200, close, "k")
            for deadline, actor, route, data, original in (
                (199, "O", "repairs", body, report),
                (210, "M", path + "/assign", assign, assigned),
                (220, "T", path + "/close", close, closed),
            ):
                now = deadline - 1
                self.assertEqual(self.call(actor, route, 200, data, "k"), original)
                now = deadline
                self.assertEqual(
                    self.call(actor, route, 409, data, "k")["code"], "RETRY_EXPIRED"
                )
            self.assertEqual(
                self.call("M", "equipment/X/repairs", 200)["items"], [closed]
            )
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM event").fetchone(), (3,))

    def test_attachment_atomicity(self):
        self.sessions["Bearer P"] = ("A", "P")
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("INSERT INTO member VALUES ('A','P','6','OPERATOR',1)")
            db.execute("INSERT INTO operator_equipment VALUES ('A','P','X')")
        with fixture(self.path, self.sessions) as self.port:
            self.assertEqual(
                self.call("O", "session", 200),
                {"site": "A", "member": "O", "role": "OPERATOR"},
            )
            stage = "test/photo-metadata"
            self.call("M", stage, 403, {"digest": "a" * 64}, "denied")
            self.call("O", stage, 400, {"digest": "bad"}, "bad")
            ids = [
                self.call("O", stage, 201, {"digest": ch * 64}, ch)["id"]
                for ch in "abcdef"
            ]
            for invalid in ([ids[0]] * 2, ids):
                self.call(
                    "O", "repairs", 400, dict(self.body, attachmentIds=invalid), "try"
                )
            body = dict(self.body, attachmentIds=ids[:5])
            self.call("P", "repairs", 409, body, "other")
            partial = dict(body, attachmentIds=[ids[0], "missing"])
            self.call("O", "repairs", 409, partial, "try")
            with closing(sqlite3.connect(self.path)) as db:
                for table in ("repair", "event", "request_result"):
                    self.assertEqual(
                        db.execute(f"SELECT count(*) FROM {table}").fetchone(), (0,)
                    )
                self.assertEqual(
                    db.execute("SELECT count(repair_id) FROM photo").fetchone(), (0,)
                )
        with fixture(self.path, self.sessions) as self.port:
            self.assertEqual(
                self.call("O", stage, 200, {"digest": "a" * 64}, "a"), {"id": ids[0]}
            )
            report = self.call("O", "repairs", 201, body, "try")
            self.call("O", "repairs", 409, body, "reuse")
            self.assertEqual(self.call("O", "repairs", 200, body, "try"), report)
        with closing(sqlite3.connect(self.path)) as db:
            links = dict(db.execute("SELECT id,repair_id FROM photo"))
            self.assertEqual(
                links, {**dict.fromkeys(ids[:5], report["id"]), ids[5]: None}
            )
            self.assertEqual(db.execute("SELECT count(*) FROM repair").fetchone(), (1,))

    def test_lifecycle(self):
        with fixture(self.path, self.sessions) as self.port:
            self.assertEqual(self.call("O", "session", 200)["role"], "OPERATOR")
            photo = {"digest": "a" * 64}
            image = self.call("O", "test/photo-metadata", 201, photo, "photo")
            self.assertEqual(
                self.call("O", "test/photo-metadata", 200, photo, "photo"), image
            )
            self.call("O", "test/photo-metadata", 409, {"digest": "b" * 64}, "photo")
            self.body["attachmentIds"] = [image["id"]]
            report = self.call("O", "repairs", 201, self.body, "report")
            self.assertEqual(
                self.call("O", "repairs", 200, self.body, "report"), report
            )
            self.call(
                "O", "repairs", 409, dict(self.body, description="Changed"), "report"
            )
            path = "repairs/" + report["id"]
            assign = {"version": 1, "assignee": "T"}
            self.call("B", path + "/assign", 404, assign, "other")
            self.call(
                "M", path + "/assign", 404, dict(assign, assignee="D"), "inactive"
            )
            self.call("M", path + "/assign", 400, {"version": 1}, "assign")
            assigned = self.call("M", path + "/assign", 200, assign, "assign")
            self.assertEqual(
                self.call("M", path + "/assign", 200, assign, "assign"), assigned
            )
            self.call("M", path + "/assign", 409, assign, "stale")
            close = {"work": "Done", "version": 2}
            self.call("T", path + "/close", 400, {"work": "Done"}, "missing")
            for actor in ("O", "U"):
                self.call(actor, path + "/close", 403, close, "wrong")
            barrier = Barrier(2)

            def race(key):
                barrier.wait(timeout=5)
                return self.call("T", path + "/close", (200, 409), close, key)

            with ThreadPoolExecutor(2) as pool:
                replies = list(pool.map(race, ["a", "b"]))
            self.assertCountEqual(
                [r.get("state", r.get("code")) for r in replies], ["CLOSED", "STALE"]
            )
            winner = next(i for i, r in enumerate(replies) if "state" in r)
            self.assertEqual(
                self.call("T", path + "/close", 200, close, ["a", "b"][winner]),
                replies[winner],
            )
            self.call("B", "equipment/X/repairs", 404)
            self.assertEqual(
                self.call("B", "reports/summary", 200), {"open": 0, "closed": 0}
            )
            self.assertEqual(self.call("U", "equipment/X/repairs", 200)["items"], [])
        restored = self.path.with_name("restored.sqlite")
        with (
            closing(sqlite3.connect(self.path)) as db,
            closing(sqlite3.connect(restored)) as target,
        ):
            self.assertEqual(db.execute("SELECT count(*) FROM event").fetchone(), (3,))
            self.assertEqual(
                db.execute("SELECT count(*) FROM request_result").fetchone(), (3,)
            )
            self.assertEqual(
                db.execute("SELECT repair_id FROM photo").fetchone(), (report["id"],)
            )
            self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
            db.backup(target)
        for file in (self.path, restored):
            with fixture(file, self.sessions) as self.port:
                self.assertEqual(
                    self.call("M", "reports/summary", 200), {"open": 0, "closed": 1}
                )
                self.assertEqual(
                    self.call("M", "equipment/X/repairs", 200)["items"],
                    [replies[winner]],
                )
                self.assertEqual(
                    self.call("O", "repairs", 200, self.body, "report"), report
                )

    def test_rejections_rollback(self):
        with fixture(self.path, self.sessions) as self.port:
            for actor in ["unknown", "D"]:
                self.call(actor, "session", 401)
            self.call("O", "reports/summary", 403)
            self.assertEqual(
                [x["id"] for x in self.call("O", "equipment", 200)["items"]], ["X"]
            )
            self.call("O", "equipment/Y/repairs", 404)
            self.call(
                "O", "repairs", 404, dict(self.body, equipmentId="Y"), "same-site"
            )
            self.call("O", "repairs", 400, self.body)
            self.call("O", "repairs", 400, {"equipmentId": "X"}, "missing")
            self.call("O", "repairs", 400, dict(self.body, site="B"), "fake")
            self.call("O", "repairs", 404, dict(self.body, equipmentId="Z"), "unit")
            self.call(
                "O", "repairs", 409, dict(self.body, attachmentIds=["missing"]), "same"
            )
            self.assertEqual(self.call("M", "reports/summary", 200)["open"], 0)
            self.call("O", "repairs", 201, self.body, "same")
            self.call("O", "repairs", 201, self.body, "another")
            self.assertEqual(self.call("M", "reports/summary", 200)["open"], 2)
            first = self.call("M", "equipment?limit=1", 200)
            self.call("B", "equipment?cursor=" + first["nextCursor"], 400)
            self.call("O", "equipment?cursor=" + first["nextCursor"], 400)
            self.call("M", "equipment/X/repairs?cursor=" + first["nextCursor"], 400)
            second = self.call(
                "M", "equipment?limit=1&cursor=" + first["nextCursor"], 200
            )
            self.assertNotEqual(first["items"], second["items"])
            self.call("M", "equipment?limit=101", 400)
            with closing(sqlite3.connect(self.path)) as db:
                db.execute("UPDATE member SET active=0 WHERE id='O'")
                db.commit()
            self.call("O", "repairs", 401, self.body, "same")

    def test_bounded_cursors_per_session(self):
        self.sessions["Bearer M2"] = self.sessions["Bearer M"]
        with fixture(self.path, self.sessions, cursor_capacity=2) as self.port:

            def issue(actor):
                return self.call(actor, "equipment?limit=1", 200)["nextCursor"]

            def follow(actor, token, status):
                return self.call(actor, "equipment?cursor=" + token, status)

            other = issue("M2")
            first, second = issue("M"), issue("M")
            follow("M2", first, 400)
            follow("M", first, 200)
            third = issue("M")
            self.assertEqual(follow("M", first, 400)["code"], "CURSOR")
            for key in (second, third):
                self.assertEqual(follow("M", key, 200)["items"][0]["id"], "Y")
            with ThreadPoolExecutor(4) as pool:
                tokens = list(pool.map(issue, ["M"] * 8))
            self.assertEqual(len(set(tokens)), 8)
            statuses = [
                self.call("M", "equipment?cursor=" + k, (200, 400), with_status=True)[0]
                for k in tokens
            ]
            self.assertEqual(statuses.count(200), 2)
            self.assertEqual(follow("M2", other, 200)["items"][0]["id"], "Y")
            self.assertEqual(
                self.call("M", "equipment?limit=1", 200)["items"][0]["id"], "X"
            )

    def test_large_pages_and_cursor_lifetime(self):
        with closing(sqlite3.connect(self.path)) as db, db:
            db.executemany(
                "INSERT INTO equipment VALUES ('A',?,?,'ACTIVE')",
                [(f"U{i:03}", f"Z{i:03}") for i in range(101)],
            )
            db.executemany(
                """INSERT INTO repair VALUES
                ('A',?,'X','O',NULL,'Sample','REPORTED',1,?,NULL,NULL)""",
                [(f"R{i:03}", i // 3) for i in range(103)],
            )
        expected = [
            f"R{i:03}" for i in sorted(range(103), key=lambda i: (-(i // 3), i))
        ]
        with fixture(self.path, self.sessions) as self.port:
            history = "equipment/X/repairs"
            for path, ordered in [
                (history, expected),
                ("equipment", ["X", "Y"] + [f"U{i:03}" for i in range(101)]),
            ]:
                first = self.call("M", path, 200)
                self.assertEqual(len(first["items"]), 25)
                cursor = first["nextCursor"]
                second = self.call("M", path + "?limit=100&cursor=" + cursor, 200)
                self.assertNotIn("nextCursor", second)
                self.assertEqual(
                    [r["id"] for r in first["items"] + second["items"]], ordered
                )
                hundred = self.call("M", path + "?limit=100", 200)
                self.assertEqual([r["id"] for r in hundred["items"]], ordered[:100])
                tail = self.call("M", path + "?cursor=" + hundred["nextCursor"], 200)
                self.assertEqual([r["id"] for r in tail["items"]], ordered[100:])
                for invalid in (
                    "limit=0",
                    "limit=101",
                    "limit=1&limit=2",
                    "cursor=",
                    "cursor=" + cursor + "&cursor=" + cursor,
                ):
                    self.call("M", path + "?" + invalid, 400)
        with fixture(self.path, self.sessions) as self.port:
            self.assertEqual(
                self.call("M", "equipment?cursor=" + cursor, 400)["code"], "CURSOR"
            )

    def test_history_page_with_new_report(self):
        now = 100
        with fixture(self.path, self.sessions, clock_ms=lambda: now) as self.port:
            path = "equipment/X/repairs"
            reports = [
                self.call("O", "repairs", 201, self.body, str(i)) for i in range(4)
            ]
            original = sorted(reports, key=lambda row: row["id"])
            first = self.call("M", path + "?limit=2", 200)
            self.assertEqual(first["items"], original[:2])
            now += 1
            newest = self.call("O", "repairs", 201, self.body, "new")
            continuation = path + "?cursor=" + first["nextCursor"]
            self.assertEqual(self.call("M", continuation, 200), {"items": original[2:]})
            self.assertEqual(self.call("M", path, 200)["items"], [newest, *original])
            self.call("O", continuation, 400)

    def test_reassignment_between_pages_and_replay(self):
        with fixture(self.path, self.sessions) as self.port:
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute("INSERT INTO operator_equipment VALUES ('A','O','Y')")
            original = self.call("O", "repairs", 201, self.body, "ticket")
            self.call("O", "repairs", 201, self.body, "another")
            history = "equipment/X/repairs"
            history_page = self.call("O", history + "?limit=1", 200)
            vehicles = self.call("O", "equipment?limit=1", 200)
            self.assertEqual(vehicles["items"][0]["id"], "X")
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute(
                    "DELETE FROM operator_equipment WHERE site='A' AND actor='O' AND equipment='X'"
                )
            self.call("O", "repairs", 404, self.body, "ticket")
            self.call("O", history + "?cursor=" + history_page["nextCursor"], 404)
            remaining = self.call(
                "O", "equipment?cursor=" + vehicles["nextCursor"], 200
            )
            self.assertEqual([r["id"] for r in remaining["items"]], ["Y"])
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute("INSERT INTO operator_equipment VALUES ('A','O','X')")
            self.assertEqual(
                self.call("O", "repairs", 200, self.body, "ticket"), original
            )
            self.assertEqual(self.call("M", "reports/summary", 200)["open"], 2)

    def test_competing_photo_claims(self):
        now = 0
        with fixture(
            self.path, self.sessions, clock_ms=lambda: now, retry_window_ms=100
        ) as self.port:
            stage = "test/photo-metadata"
            ids = [
                self.call("O", stage, 201, {"digest": k * 64}, k)["id"] for k in "ab"
            ]

            def race(photo_id):
                barrier = Barrier(2)

                def submit(key):
                    barrier.wait(timeout=5)
                    return self.call(
                        "O",
                        "repairs",
                        (201, 409),
                        dict(self.body, attachmentIds=[photo_id]),
                        key,
                        with_status=True,
                    )

                with ThreadPoolExecutor(2) as pool:
                    return list(pool.map(submit, ["left", "right"]))

            now = 100
            expired = race(ids[0])
            self.assertEqual(
                [(s, r["code"]) for s, r in expired], [(409, "PHOTO_UNAVAILABLE")] * 2
            )
            fresh = self.call("O", stage, 201, {"digest": "c" * 64}, "c")["id"]
            now = 199
            replies = race(fresh)
            self.assertCountEqual([s for s, _ in replies], [201, 409])
            winner = next(r["id"] for s, r in replies if s == 201)
            self.assertEqual(
                next(r["code"] for s, r in replies if s == 409), "PHOTO_UNAVAILABLE"
            )
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(
                dict(db.execute("SELECT id,repair_id FROM photo")),
                {ids[0]: None, ids[1]: None, fresh: winner},
            )
            for table in ("repair", "event", "request_result"):
                self.assertEqual(
                    db.execute(f"SELECT count(*) FROM {table}").fetchone(), (1,)
                )

    def test_direct_insert(self):
        with (
            closing(sqlite3.connect(self.path)) as db,
            self.assertRaises(sqlite3.IntegrityError),
        ):
            db.execute(
                "INSERT INTO repair VALUES ('A','P','X','O','D','Bad','ASSIGNED',2,100,NULL,NULL)"
            )

    def test_transfer_same_ids_no_history_or_replay_leak(self):
        self.sessions["Bearer BO"] = ("B", "O")
        history = "equipment/X/repairs"
        with fixture(self.path, self.sessions) as self.port:
            old = self.call("O", "repairs", 201, self.body, "shared")
            with closing(sqlite3.connect(self.path)) as db:
                db.executescript("""
                    PRAGMA foreign_keys=ON;
                    BEGIN;
                    UPDATE equipment SET lifecycle='TRANSFERRED' WHERE site='A' AND id='X';
                    UPDATE equipment SET id='X' WHERE site='B' AND id='Z';
                    INSERT INTO member VALUES ('B','O','1','OPERATOR',1);
                    INSERT INTO operator_equipment VALUES ('B','O','X');
                    COMMIT;
                """)
            # The original operator still has a historical grant, not write access.
            self.assertEqual(self.call("O", history, 200)["items"], [old])
            for key in ("shared", "another"):
                self.assertEqual(
                    self.call("O", "repairs", 404, self.body, key)["code"], "NOT_FOUND"
                )
            self.assertEqual(self.call("B", history, 200)["items"], [])
            new = self.call("BO", "repairs", 201, self.body, "shared")
            self.assertNotEqual(old["id"], new["id"])
            self.assertEqual(self.call("BO", "repairs", 200, self.body, "shared"), new)
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute(
                    "DELETE FROM operator_equipment WHERE site='A' AND actor='O'"
                )
            self.assertEqual(self.call("O", history, 404)["code"], "NOT_FOUND")
            for actor, expected in (("M", old), ("B", new), ("BO", new)):
                self.assertEqual(self.call(actor, history, 200)["items"], [expected])
            for actor in ("M", "B"):
                self.assertEqual(
                    self.call(actor, "reports/summary", 200), {"open": 1, "closed": 0}
                )

    def test_two_managers_assign_same_version(self):
        self.sessions["Bearer N"] = ("A", "N")
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("INSERT INTO member VALUES ('A','N','6','MANAGER',1)")
        with fixture(self.path, self.sessions) as self.port:
            ticket = self.call("O", "repairs", 201, self.body, "open")
            path = "repairs/" + ticket["id"] + "/assign"
            barrier = Barrier(2)

            def assign(pair):
                manager, tech = pair
                barrier.wait(timeout=5)
                return self.call(
                    manager,
                    path,
                    (200, 409),
                    {"assignee": tech, "version": 1},
                    "assign",
                    with_status=True,
                )

            pairs = [("M", "T"), ("N", "U")]
            with ThreadPoolExecutor(2) as pool:
                replies = list(pool.map(assign, pairs))
            self.assertCountEqual([s for s, _ in replies], [200, 409])
            win = next(i for i, (status, _) in enumerate(replies) if status == 200)
            manager, tech = pairs[win]
            self.assertEqual(replies[1 - win][1]["code"], "STALE")
            self.assertEqual(
                self.call(
                    manager, path, 200, {"assignee": tech, "version": 1}, "assign"
                ),
                replies[win][1],
            )
            with closing(sqlite3.connect(self.path)) as db:
                self.assertEqual(
                    db.execute("SELECT assignee,version,state FROM repair").fetchall(),
                    [(tech, 2, "ASSIGNED")],
                )
                self.assertEqual(
                    db.execute(
                        "SELECT actor,version FROM event WHERE action='ASSIGN'"
                    ).fetchall(),
                    [(manager, 2)],
                )
                self.assertEqual(
                    db.execute(
                        "SELECT actor FROM request_result WHERE version=2"
                    ).fetchall(),
                    [(manager,)],
                )
                self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_disabled_session_cannot_replay_or_read(self):
        with fixture(self.path, self.sessions) as self.port:
            ticket = self.call("O", "repairs", 201, self.body, "retry")
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute("UPDATE member SET active=0 WHERE site='A' AND id='O'")
            errors = [
                self.call("O", "session", 401),
                self.call("O", "equipment/X/repairs", 401),
                self.call("O", "repairs", 401, self.body, "retry"),
                self.call("O", "repairs", 401, self.body, "new"),
            ]
            self.assertEqual({e["code"] for e in errors}, {"INACTIVE"})
            self.assertEqual(len({e["requestId"] for e in errors}), len(errors))
            self.assertNotIn(ticket["id"], json.dumps(errors))
            self.assertEqual(
                self.call("M", "equipment/X/repairs", 200)["items"], [ticket]
            )
            with closing(sqlite3.connect(self.path)) as db:
                for table in ("repair", "event", "request_result"):
                    self.assertEqual(
                        db.execute(f"SELECT count(*) FROM {table}").fetchone(), (1,)
                    )
