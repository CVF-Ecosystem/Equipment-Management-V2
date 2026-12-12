"""Finite checks for the frozen synthetic H2 draft. No production import."""

import hashlib
import json
import re
import sqlite3
import sys
import unicodedata
from contextlib import closing
from copy import deepcopy
from datetime import datetime
from decimal import Decimal
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from check_examples import example

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from backend.local_contract import Rejected, fixture, write

if not __debug__:
    raise RuntimeError("Enable assertions")
drafts = {
    "draft.1": (
        "H2-V1-20261212-01.zip",
        "854c3de40f30fd8faedb9a8b892fed6abfeb7b794d02597caccf0bf7efa10b70",
        "22a85585ee04ca5641fdbe6f1c12a56150f9629d3322213cc1f40cc5db691f29",
    ),
    "draft.2": (
        "H2-V1-20261212-01-draft.2.zip",
        "948f4be0ec2e1ccae48e4b9269d1f1de8712f1eff2b61ea23d2d6f455e73bc26",
        "2e7fae6717b68aac6ad595e9a1ca294f643413f4cbcf46e989bb7a257dade90a",
    ),
}
if sys.argv[1:] not in ([], ["draft.1"], ["draft.2"]):
    raise SystemExit("Usage: python -B docs/specs/B2_h2_review.py [draft.1|draft.2]")
draft = sys.argv[1] if sys.argv[1:] else "draft.2"
filename, zip_hash, manifest_hash = drafts[draft]
archive = ROOT / "docs/reviews/B2" / filename
assert hashlib.sha256(archive.read_bytes()).hexdigest() == zip_hash
with ZipFile(archive) as z:
    assert hashlib.sha256(z.read("manifest.json")).hexdigest() == manifest_hash
    manifest = json.loads(z.read("manifest.json"))
    assert (
        manifest["handoff"] == "H2-V1-20261212-01"
        and manifest["version"] == "0.1.0-" + draft
    )
    assert len(z.namelist()) == 5 and set(z.namelist()) == set(manifest["sha256"]) | {
        "manifest.json"
    }
    for name, digest in manifest["sha256"].items():
        assert hashlib.sha256(z.read(name)).hexdigest() == digest
    spec, sample, suite = [
        json.loads(z.read(n + ".json")) for n in ("dictionary", "sample", "cases")
    ]
for obj in (spec, sample, suite):
    assert all(obj[k] == manifest[k] for k in ("handoff", "version"))


def require(ok, code):
    if not ok:
        raise ValueError(code)


def validate(data):
    require(data["version"] == spec["version"], "UNSUPPORTED_VERSION")
    tables = {}
    assert set(data["tables"]) == set(spec["tables"])
    for name, desc in spec["tables"].items():
        t = data["tables"][name]
        require(
            t["header"] == [col["name"] for col in desc["columns"]], "HEADER_MISMATCH"
        )
        rows = tables[name] = []
        for values in t["rows"]:
            require(len(values) == len(t["header"]), "MISSING_FIELD")
            row = dict(zip(t["header"], values, strict=True))
            for col in desc["columns"]:
                value = row[col["name"]]
                kind = col["type"]
                if value is None:
                    require(col["nullable"], "MISSING_FIELD")
                elif kind == "hours":
                    require(
                        re.fullmatch(r"(0|[1-9][0-9]*)\.[0-9]{3}", value),
                        "INVALID_HOURS",
                    )
                elif kind == "instant":
                    try:
                        require(value.endswith("+07:00"), "INVALID_TIME")
                        datetime.strptime(value, "%Y-%m-%dT%H:%M:%S%z")
                    except ValueError as exc:
                        raise ValueError("INVALID_TIME") from exc
                elif kind in ("id", "key"):
                    assert re.fullmatch("[A-Za-z0-9][A-Za-z0-9_-]{0,63}", value)
                elif kind == "text":
                    assert value and value == unicodedata.normalize(
                        "NFC", value.strip()
                    )
                elif kind == "bool":
                    assert type(value) is bool
                elif kind == "rev":
                    assert type(value) is int and value > 0
                else:
                    assert (
                        kind == "year" and type(value) is int and 1000 <= value <= 9999
                    )
            rows.append(row)
        for keys in [desc["pk"], *desc["unique"]]:
            require(
                len({tuple(r[k] for k in keys) for r in rows}) == len(rows),
                "DUPLICATE_KEY",
            )
    for name, desc in spec["tables"].items():
        for col in desc["columns"]:
            if "ref" in col:
                target, key = col["ref"].split(".")
                refs = {r[key] for r in tables[target]}
                for r in tables[name]:
                    require(r[col["name"]] is None or r[col["name"]] in refs, "ORPHAN")
    require(
        {r["store"] for r in tables["origin"]} == {"MAIN", "YEAR", "DEEP"},
        "INCOMPLETE_SOURCE",
    )
    for row in tables["submission"]:
        questions = {
            q["question_id"]
            for q in tables["question"]
            if all(q[k] == row[k] for k in ("form_id", "form_version"))
        }
        require(questions, "UNKNOWN_FORM")
        assert questions == {
            a["question_id"]
            for a in tables["answer"]
            if a["submission_id"] == row["submission_id"]
        }
    for r in tables["repair"]:
        history = sorted(
            (h for h in tables["repair_history"] if h["repair_id"] == r["repair_id"]),
            key=lambda h: h["revision"],
        )
        assert [h["revision"] for h in history] == list(range(1, r["revision"] + 1))
        assert all(history[-1][k] == r[k] for k in ("status", "end_at"))
        for o in tables["origin"]:
            if o["repair_id"] == r["repair_id"]:
                assert o["revision"] in {h["revision"] for h in history}
                assert o["source_year"] == int(r["start_at"][:4])
    return tables


def negative(case, x):
    data = deepcopy(sample)
    t = data["tables"]

    def find(name, key):
        return next(row for row in t[name]["rows"] if row[0] == key)

    if case == "N01":
        old, new = x["rename"].split("->")
        h = t["asset"]["header"]
        h[h.index(old)] = new
    elif case == "N02":
        t["asset"]["rows"].append(find("asset", x["append_copy"]))
    elif case == "N03":
        data["version"] = x["version"]
    elif case == "N04":
        find("repair", "REP-02")[1] = x["asset_id"]
    elif case == "N05":
        find("reading", "L-2")[3] = x["value"]
    elif case == "N06":
        find("reading", "L-2")[2] = x["at"]
    elif case == "N07":
        t["origin"]["rows"].remove(find("origin", x["missing_store"]))
    elif case == "N08":
        find("repair", "REP-02").pop(t["repair"]["header"].index(x["remove"]))
    elif case == "N09":
        find("submission", "SUB-1")[5] = x["form_version"]
    elif case == "N10":
        t["asset"]["header"][1] = x["replace_label"]
    try:
        validate(data)
    except ValueError as exc:
        return {"code": str(exc)}
    return {"code": "ACCEPTED"}


def readings(case, x, t):
    rows = {r["reading_id"]: r for r in t["reading"]}
    if case.startswith("T01"):
        valid = [
            r
            for k, r in rows.items()
            if k not in x.get("invalid", []) and r["valid"] and r["at"][:10] == x["day"]
        ]
        pick = example(
            "hours", {"readings": [(r["at"][:16], r["reading_id"]) for r in valid]}
        )[1]
        return {
            "pick": pick,
            **({"value": rows[pick]["value"]} if case == "T01" else {}),
        }
    a, b = rows["L-2"], rows["L-4"]
    if case.startswith("T02"):
        hours, flag = example(
            "delta",
            {
                "first": Decimal(a["value"]),
                "last": Decimal(x.get("replace_L4", b["value"])),
            },
        )
        result = {"hours": str(hours), "alert": flag == "REVIEW"}
        if case == "T02":
            assert all(r["at"][:10] != x["absent_day"] for r in rows.values())
            result.update({"periods": 1, "from": a["at"][:10], "to": b["at"][:10]})
        return result
    hours, flag = example(
        "delta",
        {
            "first": Decimal(b["value"]) if case == "T03" else None,
            "last": Decimal(rows["L-5"]["value"] if case == "T03" else b["value"]),
        },
    )
    return {
        "code": {"RESET": "RESET_REVIEW", "MISSING": "MISSING_START"}[flag],
        "hours": hours,
    }


def merge(case, x, t):
    r = next(r for r in t["repair"] if r["repair_id"] == "REP-01")
    copies = {
        o["store"]: dict(r) for o in t["origin"] if o["repair_id"] == r["repair_id"]
    }
    if case == "T04b":
        copies["YEAR"]["end_at"] = x["end_Y01"]
    results = []
    for order in x.get("orders", [list(copies)]):
        pair = [copies[k] for k in order]
        decision = example(
            "merge",
            {
                "keys": [p["repair_id"] for p in pair],
                "values": [p["end_at"] for p in pair],
            },
        )
        if decision == "RECONCILE":
            results.append(
                {
                    "code": "CONTENT_CONFLICT",
                    "accepted": 0,
                    "duplicates": 0,
                    "quarantined": len(pair),
                    "seconds": None,
                }
            )
        else:
            assert decision == "ONCE"
            minutes = example(
                "downtime",
                {
                    "start": r["start_at"],
                    "end": r["end_at"],
                    "day": x["day"] + "T00:00:00+07:00",
                },
            )
            results.append(
                {
                    "accepted": 1,
                    "duplicates": len(pair) - 1,
                    "quarantined": 0,
                    "seconds": int(minutes * 60),
                }
            )
    assert all(item == results[0] for item in results)
    return results[0]


def requests(case, x, t, *, assigned_control=False):
    with closing(sqlite3.connect(":memory:")) as db:
        db.row_factory = sqlite3.Row
        db.executescript((ROOT / "docs/specs/B2_SCHEMA.sql").read_text(encoding="utf8"))
        db.executescript("""
        INSERT INTO site VALUES ('S-A','A');
        INSERT INTO member VALUES ('S-A','O','1','OPERATOR',1),('S-A','T','2','TECH',1);
        """)
        for row in t["asset"]:
            db.execute(
                "INSERT INTO equipment VALUES ('S-A',?,?,'ACTIVE')",
                (row["asset_id"], row["asset_id"]),
            )
            db.execute(
                "INSERT INTO operator_equipment VALUES ('S-A','O',?)",
                (row["asset_id"],),
            )
        db.commit()

        def send(key, asset, at):
            with db:
                return write(
                    db,
                    ("S-A", "O", "OPERATOR"),
                    "/v1/repairs",
                    key,
                    {"equipmentId": asset, "description": "H2"},
                    int(datetime.fromisoformat(at).timestamp() * 1000),
                    None,
                )

        if case == "T05":
            replies = [send(k, "PT-01", x["at"]) for k in x["keys"]]
            ids = [r["id"] for _, r in replies]
            assert ids[0] == ids[1] and ids[1] != ids[2]
            return {
                "results": [
                    {201: "CREATED", 200: "REPLAY"}[status] for status, _ in replies
                ],
                "unique": len(set(ids)),
            }
        if case == "T05b":
            record = next(r for r in t["request"] if r["request_key"] == "report-1")
            send(record["request_key"], record["asset_id"], record["at"])
            before = db.total_changes
            try:
                send(record["request_key"], x["asset_id"], record["at"])
            except Rejected as exc:
                return {"code": exc.code, "writes": db.total_changes - before}
            raise AssertionError("duplicate accepted")
        repair = next(r for r in t["repair"] if r["repair_id"] == "REP-02")
        _, ticket = send("report-2", repair["asset_id"], repair["start_at"])
        if assigned_control:
            # Separate V2 control, never infer an assignee from source data.
            with db:
                db.execute("INSERT INTO member VALUES ('S-A','M','3','MANAGER',1)")
                _, assigned = write(
                    db,
                    ("S-A", "M", "MANAGER"),
                    "/v1/repairs/" + ticket["id"] + "/assign",
                    "assign",
                    {"version": ticket["version"], "assignee": "T"},
                    int(datetime.fromisoformat(repair["start_at"]).timestamp() * 1000),
                    None,
                )
            x = {**x, "expected_revisions": [assigned["version"]] * len(x["close_at"])}
        results = []
        for rev, at in zip(x["expected_revisions"], x["close_at"], strict=True):
            try:
                with db:
                    write(
                        db,
                        ("S-A", "T", "TECH"),
                        "/v1/repairs/" + ticket["id"] + "/close",
                        "close-" + str(len(results)),
                        {"version": rev, "work": "H2"},
                        int(datetime.fromisoformat(at).timestamp() * 1000),
                        None,
                    )
                results.append("UPDATED")
            except Rejected as exc:
                results.append(exc.code)
        return {
            "results": results,
            "revision": db.execute("SELECT version FROM repair").fetchone()[0],
        }


def close_branch(x, t, *, assigned):
    source = next(r for r in t["repair"] if r["repair_id"] == "REP-02")
    site, asset = source["site_id"], source["asset_id"]
    assert (site, asset, source["revision"], source["end_at"]) == (
        "S-A",
        "PT-02",
        x["source_revision"],
        None,
    )
    step = x["assignment_step"]
    assert step["assigned"] is True and x["control"]["assigned"] is False
    branch = x if assigned else x["control"]
    assert len(set(branch["request_keys"])) == len(branch["request_keys"]) == 2
    times = [source["start_at"], step["at"], *x["close_at"]]
    assert times == sorted(times)
    for at in times:
        assert [
            a["site_id"]
            for a in t["assignment"]
            if a["asset_id"] == asset
            and a["valid_from"] <= at
            and (not a["valid_to"] or at < a["valid_to"])
        ] == [site]

    runtime = ROOT / ".cvf/runtime"
    runtime.mkdir(parents=True, exist_ok=True)
    sessions = {"Bearer " + actor: (site, actor) for actor in ("O", "M", "T")}
    with (
        TemporaryDirectory(dir=runtime) as tmp,
        closing(sqlite3.connect(Path(tmp) / "probe.sqlite")) as db,
    ):
        db.executescript((ROOT / "docs/specs/B2_SCHEMA.sql").read_text(encoding="utf8"))
        with db:
            db.execute("INSERT INTO site VALUES (?, 'Sample')", (site,))
            db.execute(
                "INSERT INTO equipment VALUES (?,?,?,'ACTIVE')", (site, asset, asset)
            )
            db.executemany(
                "INSERT INTO member VALUES (?,?,?,?,1)",
                [
                    (site, a, a, role)
                    for a, role in zip(
                        "OMT", ("OPERATOR", "MANAGER", "TECH"), strict=True
                    )
                ],
            )
            db.execute("INSERT INTO operator_equipment VALUES (?,'O',?)", (site, asset))
        now = 0

        def post(actor, path, key, body, at):
            nonlocal now
            now = int(datetime.fromisoformat(at).timestamp() * 1000)
            with closing(HTTPConnection("127.0.0.1", port, timeout=5)) as client:
                client.request(
                    "POST",
                    "/v1/repairs" + path,
                    json.dumps(body),
                    {
                        "Authorization": "Bearer " + actor,
                        "Idempotency-Key": key,
                        "Content-Type": "application/json",
                    },
                )
                response = client.getresponse()
                return response.status, json.loads(response.read())

        def snapshot():
            return tuple(
                db.execute("SELECT * FROM " + table + " ORDER BY rowid").fetchall()
                for table in ("repair", "event", "request_result")
            )

        with fixture(
            Path(tmp) / "probe.sqlite", sessions, clock_ms=lambda: now
        ) as port:
            status, ticket = post(
                "O",
                "",
                "report-2",
                {"equipmentId": asset, "description": "H2"},
                source["start_at"],
            )
            assert (
                status == 201
                and ticket["state"] == "REPORTED"
                and ticket["version"] == x["receiver_initial_revision"]
            )
            path = "/" + ticket["id"]
            versions = [ticket["version"]]
            if assigned:
                status, updated = post(
                    "M",
                    path + "/assign",
                    "assign",
                    {"version": step["expected_revision"], "assignee": "T"},
                    step["at"],
                )
                assert (
                    status == 200
                    and updated["state"] == "ASSIGNED"
                    and updated["version"] == step["receiver_revision"]
                )
                assert db.execute("SELECT assignee FROM repair").fetchone() == ("T",)
                versions.append(updated["version"])
            results = []
            statuses = []
            for key, rev, at in zip(
                branch["request_keys"],
                branch["expected_revisions"],
                x["close_at"],
                strict=True,
            ):
                before = snapshot()
                status, result = post(
                    "T", path + "/close", key, {"version": rev, "work": "H2 " + key}, at
                )
                statuses.append(status)
                if status == 200:
                    assert result["state"] == "CLOSED"
                    results.append("UPDATED")
                else:
                    assert before == snapshot()
                    results.append(result["code"])
                versions.append(db.execute("SELECT version FROM repair").fetchone()[0])
        closes = db.execute(
            "SELECT count(*) FROM event WHERE action='CLOSE'"
        ).fetchone()[0]
        end = db.execute("SELECT closed_ms FROM repair").fetchone()[0]
        print(
            "T05c",
            "assigned" if assigned else "unassigned",
            "HTTP",
            statuses,
            "versions",
            versions,
            "closes",
            closes,
            "codes",
            results,
        )
        assert statuses == ([200, 409] if assigned else [403, 403])
        assert versions == ([1, 2, 3, 3] if assigned else [1, 1, 1])
        actual = {
            "results": results,
            "revision": versions[-1],
            "successful_closes": closes,
        }
        if assigned:
            zone = datetime.fromisoformat(x["close_at"][0]).tzinfo
            actual["end_at"] = datetime.fromtimestamp(end / 1000, zone).isoformat()
        else:
            assert end is None
        return actual


def submission_probe(x, t):
    # SQLite transaction experiment only, not a Checklist connector.
    with closing(sqlite3.connect(":memory:")) as db:
        db.executescript("""
        CREATE TABLE submissions(id TEXT PRIMARY KEY, source TEXT, source_key TEXT, UNIQUE(source, source_key));
        CREATE TABLE answers(id TEXT, q TEXT, value TEXT, PRIMARY KEY(id,q));
        CREATE TABLE positions(source TEXT PRIMARY KEY, last_key TEXT);
        """)
        sub = t["submission"][0]

        def attempt(fail):
            with db:
                db.execute(
                    "INSERT INTO submissions VALUES (:submission_id,:source,:source_key)",
                    sub,
                )
                for i, row in enumerate(t["answer"], 1):
                    db.execute(
                        "INSERT INTO answers VALUES (:submission_id,:question_id,:value)",
                        row,
                    )
                    if fail and i == x["fail_after_answer"]:
                        raise InterruptedError
                db.execute("INSERT INTO positions VALUES (:source,:source_key)", sub)

        try:
            attempt(True)
        except InterruptedError:
            pass

        def count(table):
            return db.execute(f"SELECT count(*) FROM {table}").fetchone()[0]

        partial = count("submissions") + count("answers")
        advanced = bool(count("positions"))
        if x["retry"]:
            attempt(False)
        assert count("answers") == len(t["answer"]) and count("positions") == 1
        return {
            "partial_writes": partial,
            "cursor_advanced_on_error": advanced,
            "submissions_after_retry": count("submissions"),
        }


def answers(case, x, t):
    if case == "T06c":
        return submission_probe(x, t)
    sub = t["submission"][0]
    old = next(
        a
        for a in t["assignment"]
        if a["asset_id"] == sub["asset_id"] and a["site_id"] == x["site"]
    )

    def present(at):
        return old["valid_from"] <= at and (not old["valid_to"] or at < old["valid_to"])

    result = {"history": present(sub["at"]) and x["history_grant"]}
    if case == "T06":
        result["current"] = present(x["as_of"])
        required = {
            q["question_id"]
            for q in t["question"]
            if q["required"]
            and all(q[k] == sub[k] for k in ("form_id", "form_version"))
        }
        result["abnormal"] = [
            a["question_id"]
            for a in t["answer"]
            if a["submission_id"] == sub["submission_id"]
            and a["question_id"] in required
            and a["value"] is None
        ]
    return result


def run():
    print(manifest["handoff"], manifest["version"], zip_hash, manifest_hash)
    original = deepcopy(sample)
    tables = validate(sample)
    if draft == 'draft.2':
        from docs.specs.B2_source_keys import source_keys

        keys = source_keys(tables)
        print('Source keys:', {name: len(rows) for name, rows in keys.items()})
    print(
        "tables, fields, rows:",
        len(tables),
        sum(len(t["header"]) for t in sample["tables"].values()),
        sum(map(len, tables.values())),
    )
    handlers = {
        "T01": readings,
        "T02": readings,
        "T03": readings,
        "T04": merge,
        "T05": requests,
        "T06": answers,
    }
    differences = []
    assert len({item["id"] for item in suite["cases"]}) == len(suite["cases"]) == 24
    for item in suite["cases"]:
        case, x = item["id"], item["input"]
        if case == "T05c" and draft == "draft.2":
            control = close_branch(x, deepcopy(tables), assigned=False)
            actual = close_branch(x, deepcopy(tables), assigned=True)
            actual["control"] = control
            actual["source_revision"] = next(
                r["revision"] for r in tables["repair"] if r["repair_id"] == "REP-02"
            )
        else:
            actual = (
                negative(case, x)
                if case.startswith("N")
                else handlers[case[:3]](case, x, deepcopy(tables))
            )
        match = actual == item["expected"]
        if not match:
            differences.append(case)
        print(case, "MATCH" if match else "DIFF", actual)
        if case == "T05c" and draft == "draft.1":
            control = requests(case, x, tables, assigned_control=True)
            print("V2 assigned control (outside 24 cases)", control)
            assert control == {"results": ["UPDATED", "STALE"], "revision": 3}
    assert original == sample
    print("Matched:", 24 - len(differences), "Differences:", differences)
    return int(bool(differences))


if __name__ == "__main__":
    sys.exit(run())
