"""Verify design examples only. Run with python -B docs/specs/check_examples.py."""

import json
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
from threading import Barrier

from jsonschema import Draft202012Validator

BASE = Path(__file__).resolve().parent
if not __debug__:
    raise RuntimeError("Run with assertions enabled")


def example(rule, x):
    if rule == "hours":
        return min(
            (pair for pair in x["readings"] if pair[0][11:] >= "06:00"), default=None
        )
    if rule == "delta":
        if x.get("first") is None or x.get("last") is None:
            return [None, "MISSING"]
        hours = x["last"] - x["first"]
        if hours < 0:
            return [None, "RESET"]
        return [hours, "REVIEW" if hours > 25 else "OK"]
    if rule == "downtime":
        start, end, day = [
            datetime.fromisoformat(x[k]) for k in ("start", "end", "day")
        ]
        duration = min(end, day + timedelta(days=1)) - max(start, day)
        return max(0, duration.total_seconds() / 60)
    if rule == "merge":
        if len(set(x["keys"])) > 1:
            return "BOTH"
        return "ONCE" if len(set(x["values"])) == 1 else "RECONCILE"
    if rule == "convert":
        if x["state"] == "ASSIGNED" and x["from"] != x["to"]:
            return "KEEP_ID_APPEND_EVENT"
        return "REJECT"
    if rule == "availability":
        if x["asset"] != "ACTIVE":
            return "HISTORY_ONLY"
        return "OPEN" if x["open"] else "CHECK_RELEASE"
    if rule == "answer":
        if not x["question"]:
            return "SKIP"
        return "OK" if x["value"].strip() else "FLAG"
    raise ValueError(rule)


def check_t04():
    """Synthetic overlapping sources. Never choose an end time by input order."""
    start = "2025-12-31T20:00"
    end = "2026-01-01T03:00"
    day = "2026-01-01"

    def daily_minutes(ends):
        decision = example("merge", {"keys": ["R1", "R1"], "values": ends})
        if decision == "RECONCILE":
            return None
        assert decision == "ONCE"
        return example("downtime", {"start": start, "end": ends[0], "day": day})

    assert daily_minutes([end, end]) == 180
    conflict = [end, "2026-01-01T04:00"]
    assert daily_minutes(conflict) is None
    assert daily_minutes(conflict[::-1]) is None
    print("T04: duplicate counted once (180 min), both conflict orders held")


def check_contract():
    doc = json.loads((BASE / "B2_OPENAPI.json").read_text(encoding="utf8"))
    defs = doc["components"]["schemas"]
    for schema in defs.values():
        Draft202012Validator.check_schema(schema)
    ids = set()
    for item in doc["paths"].values():
        for verb, operation in item.items():
            ids.add(operation["operationId"])
            if verb == "post":
                assert any(
                    p["name"] == "Idempotency-Key" and p["required"]
                    for p in operation["parameters"]
                )
            assert all(k in operation["responses"] for k in ("401", "403", "409"))
    assert len(ids) == 8

    def check_refs(node):
        if isinstance(node, dict):
            if "$ref" in node:
                assert node["$ref"].split("/")[-1] in defs
            for value in node.values():
                check_refs(value)
        if isinstance(node, list):
            for value in node:
                check_refs(value)

    check_refs(doc)
    report = {"description": "Rò dầu", "equipmentId": "XN01"}
    tests = [
        ("Report", report, True),
        ("Report", {}, False),
        ("Report", dict(report, site="OTHER"), False),
        ("Report", dict(report, description="  "), False),
        ("Report", dict(report, attachmentIds=["a", "a"]), False),
        ("Assign", {"version": 1, "assignee": "T"}, True),
        ("Close", {"version": 0, "work": "X"}, False),
        ("Close", {"version": 2, "work": "Đã sửa"}, True),
        ("Repair", {"version": 3, "state": "CLOSED", "id": "P02"}, True),
        ("Repair", {"version": 2, "state": "INVALID", "id": "P02"}, False),
    ]
    for name, body, valid in tests:
        assert Draft202012Validator(defs[name]).is_valid(body) == valid, body
    print("API schema examples:", len(tests), "paths:", len(ids))


def check_model():
    # Shared memory only. Two independent connections race with the same version.
    uri = "file:b2fixture?mode=memory&cache=shared"
    db = sqlite3.connect(uri, uri=True)
    db.executescript((BASE / "B2_SCHEMA.sql").read_text(encoding="utf8"))
    db.executescript("""
        INSERT INTO site VALUES ('A','Sample A'),('B','Sample B');
        INSERT INTO member VALUES ('A','O','1','OPERATOR',1),('A','T','2','TECH',1),
         ('A','M','3','MANAGER',1),('B','X','4','TECH',1);
        INSERT INTO equipment VALUES ('A','01','XN01','ACTIVE'),('B','02','XN01','ACTIVE');
        INSERT INTO repair VALUES ('A','P','01','O',NULL,'Sample','REPORTED',1,100,NULL,NULL);
        INSERT INTO event VALUES ('A','P',1,'O','REPORT',100);
        INSERT INTO request_result VALUES ('A','O','report','K','digest','P',1,'{"id":"P"}',NULL);
    """)
    blocked = [
        "INSERT INTO equipment VALUES ('A','02','XN01','ACTIVE')",
        "INSERT INTO repair VALUES ('A','Q','02','O',NULL,'X','REPORTED',1,100,NULL,NULL)",
        "INSERT INTO photo VALUES ('A','img','O','Missing',lower(hex(zeroblob(32))),NULL)",
        "UPDATE repair SET state='ASSIGNED',version=2,assignee='X'",
        "UPDATE repair SET state='CLOSED',version=2,assignee='T',work='X',closed_ms=101",
        "DELETE FROM event",
        "UPDATE event SET actor='M'",
        "INSERT INTO request_result SELECT * FROM request_result",
    ]
    for sql in blocked:
        try:
            with db:
                db.execute(sql)
        except sqlite3.IntegrityError:
            continue
        raise AssertionError(sql)

    assign = "UPDATE repair SET assignee='T',state='ASSIGNED',version=2 WHERE version=1 AND site='A' AND id='P'"
    try:
        with db:
            db.execute(assign)
            db.execute("INSERT INTO event VALUES ('A','P',2,'X','ASSIGN',200)")
    except sqlite3.IntegrityError:
        pass
    assert db.execute("SELECT version FROM repair").fetchone() == (1,)
    with db:
        db.execute(assign)
        db.execute("INSERT INTO event VALUES ('A','P',2,'M','ASSIGN',200)")
    barrier = Barrier(2)

    def close_once(_):
        conn = sqlite3.connect(uri, uri=True)
        try:
            conn.execute("PRAGMA foreign_keys=ON")
            barrier.wait(timeout=5)
            for attempt in range(30):
                try:
                    with conn:
                        changed = conn.execute("""UPDATE repair SET state='CLOSED',version=3,
                            work='Sample',closed_ms=300 WHERE site='A' AND id='P'
                            AND assignee='T' AND state='ASSIGNED' AND version=2""").rowcount
                        if changed:
                            conn.execute(
                                "INSERT INTO event VALUES ('A','P',3,'T','CLOSE',300)"
                            )
                    return changed
                except sqlite3.OperationalError as error:
                    if "locked" not in str(error):
                        raise
                    import time

                    time.sleep(0.005)
            raise AssertionError("write remained locked")
        finally:
            conn.close()

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(close_once, range(2))) == [0, 1]
    assert db.execute("SELECT count(*) FROM event WHERE action='CLOSE'").fetchone() == (
        1,
    )
    assert not db.execute("PRAGMA foreign_key_check").fetchall()
    snapshot = sqlite3.connect(":memory:")
    db.backup(snapshot)
    assert snapshot.execute("SELECT state,version FROM repair").fetchone() == (
        "CLOSED",
        3,
    )
    assert snapshot.execute("SELECT count(*) FROM event").fetchone() == (3,)
    snapshot.close()
    db.close()
    print(
        "SQLite: 8 rejected writes, rollback, two writers, one close, restored snapshot"
    )


if __name__ == "__main__":
    cases = json.loads((BASE / "B1_CASES.json").read_text(encoding="utf8"))["examples"]
    assert len({case["id"] for case in cases}) == len(cases) == 21
    for case in cases:
        assert example(case["rule"], case["input"]) == case["expected"], case["id"]
    print("B1 examples:", len(cases))
    check_t04()
    check_contract()
    check_model()
