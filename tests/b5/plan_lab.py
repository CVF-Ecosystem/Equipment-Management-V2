"""J07-J10. Synthetic repairs, assignments, retained history and local deadlines."""

import argparse
import json
import subprocess
import sys
import time
from contextlib import closing
from http.client import HTTPConnection

from catalog import APP, DIST, HERE, b3, base
from catalog_api import parallel
from flow_lab import seed
from import_lab import ImportLab, sql_source
from journal_lab import JournalLab
from life_lab import T, book, decision

WEB = APP / "web" / "plan"
DAY = 86_400_000
WHY = "Điều chỉnh theo ca"
NEW = {
    "action": "CREATE",
    "equipment": "001",
    "description": "Kiểm tra theo kế hoạch",
    "dueMs": T + DAY * 3,
    "reason": WHY,
}


class PlanLab(JournalLab):
    def boot_import(self, seed=True, fixture=True):
        if seed:
            self.sql(sql_source("journal.sql"))
            self.sql(sql_source("plan.sql"))
        ImportLab.boot_import(self, seed, fixture)

    def post(self, user, body, key, status=201, *, path="/v2/plan"):
        headers = {"Content-Type": "application/json"}
        if user:
            headers["Authorization"] = "Bearer " + user
        if key:
            headers["Idempotency-Key"] = key
        with closing(HTTPConnection("127.0.0.1", self.port, timeout=10)) as c:
            c.request("POST", path, json.dumps(body), headers)
            r = c.getresponse()
            value = json.loads(r.read())
            assert r.getheader("X-Request-Id")
            assert r.status in (status if isinstance(status, tuple) else [status]), (
                key,
                status,
                r.status,
                value.get("code"),
            )
            if r.status >= 400:
                assert value["code"]
            return value


def get(lab, manager, rid):
    return next(x for x in lab.v2("plan", manager)["items"] if x["id"] == rid)


def change(rid, revision, kind, due=None):
    return {
        "action": "CONVERT",
        "id": rid,
        "revision": revision,
        "kind": kind,
        "dueMs": due,
        "reason": WHY,
    }


def extend(rid, revision, days):
    return {
        "action": "EXTEND",
        "id": rid,
        "revision": revision,
        "dueMs": T + DAY * days,
        "reason": WHY,
    }


def verify(lab):
    a, b, op, tech, admin = map(lab.login, ["A-M", "B-M", "A-NV01", "A-NV03", "A-D"])
    post = lab.post
    for who, code in [(None, 401), (op, 403), (tech, 403), (admin, 403)]:
        lab.v2("plan", who, status=code)
        post(who, NEW, "no", code)
    for patch in (
        {"reason": " "},
        {"actor": "A-M"},
        {"dueMs": None},
        {"description": ""},
        {"dueMs": True},
    ):
        post(a, {**NEW, **patch}, "bad", 400)
    post(a, NEW, None, 400)
    assert post(a, {**NEW, "dueMs": T}, "past", 409)["code"] == "DEADLINE"
    assert not lab.v2("plan", a)["items"]
    pair = parallel(lambda _: post(a, NEW, "new", (200, 201)))
    assert pair[0] == pair[1] and pair[0]["revision"] == 1
    rid = pair[0]["id"]
    assert len(lab.v2("plan", a)["items"]) == 1
    post(a, {**NEW, "reason": "Khác"}, "new", 409)
    assert not lab.v2("plan", b)["items"]
    post(b, change(rid, 1, "BREAKDOWN"), "foreign", 404)
    post(a, change(rid, 1, "BREAKDOWN"), "early", 409)
    post(a, extend(rid, 1, 4), "early-ext", 409)
    assert lab.call("reports/summary", a) == {"open": 1, "closed": 0}
    # The actual transfer must not proceed while the planned job is open.
    pending = book(lab, a, "B")
    assert decision(lab, b, pending, code="B-001", status=409)["code"] == "OPEN_REPAIR"

    def assign(ticket):
        lab.call(
            f"repairs/{ticket}/assign",
            a,
            {"version": 1, "assignee": "A-NV03"},
            "assign" + ticket,
        )

    def finish(ticket):
        return lab.call(
            f"repairs/{ticket}/close",
            tech,
            {"version": 2, "work": "Đã hoàn tất"},
            "end" + ticket,
        )

    assign(rid)
    note = lab.journal(
        tech, {"repairId": rid, "text": "Kiểm tra lần đầu"}, 201, key="note"
    )
    first = get(lab, a, rid)
    assert (
        first["kind"] == "PLANNED"
        and first["dueMs"] == NEW["dueMs"]
        and first["version"] == 2
    )
    post(a, change(rid, 1, "PLANNED"), "same", 409)
    post(a, change(rid, 1, "BREAKDOWN"), "convert")
    post(a, change(rid, 1, "PLANNED"), "stale", 409)
    post(a, change(rid, 2, "PLANNED"), "back")
    item = get(lab, a, rid)
    assert (
        item["dueMs"] == NEW["dueMs"]
        and item["version"] == 2
        and item["assignee"] == "A-NV03"
    )
    assert lab.v2("workshop", tech)["items"][0]["notes"] == [note]
    assert [r["kind"] for r in item["history"]] == ["PLANNED", "BREAKDOWN", "PLANNED"]
    print(
        "J07 J08 planned work, scoped access, stable id, transfer block and conversion OK",
        flush=True,
    )
    for days in [2, 3]:
        post(a, extend(rid, 3, days), "invalid", (400, 409))
    post(a, extend(rid, 3, 4), "e1")
    post(a, extend(rid, 4, 5), "e2")
    assert post(a, extend(rid, 3, 4), "e1", 200) == {"id": rid, "revision": 4}
    item = get(lab, a, rid)
    assert not item["review"] and item["dueMs"] == T + DAY * 5 and item["revision"] == 5
    assert [r["revision"] for r in item["history"]] == [1, 2, 3, 4, 5]
    assert all(
        r["actor"] == "A-M" and r["reason"] == WHY and r["atMs"] == T
        for r in item["history"]
    )
    assert [
        (r["sequence"], r["previousMs"], r["dueMs"]) for r in item["history"][-2:]
    ] == [(1, T + DAY * 3, T + DAY * 4), (2, T + DAY * 4, T + DAY * 5)]
    assert lab.sql("SELECT opened_ms||'|'||version FROM repair") == f"{T}|2"
    lab.shutdown()
    lab.boot_import(seed=False)
    a, b, op, tech = map(lab.login, ["A-M", "B-M", "A-NV01", "A-NV03"])
    assert get(lab, a, rid) == item
    print(
        "J09 same-time extension sequence, deadlines, original opening and restart OK",
        flush=True,
    )
    fault = lab.call(
        "repairs",
        op,
        {"equipmentId": "001", "description": "Báo hỏng đột xuất"},
        "fault",
        201,
    )["id"]
    assign(fault)
    assert get(lab, a, fault)["kind"] == "BREAKDOWN"
    post(a, change(fault, 0, "PLANNED"), "missing", (400, 409))
    post(a, change(fault, 0, "PLANNED", T + DAY * 2), "schedule")
    results = parallel(
        lambda i: post(a, extend(fault, 1, i + 3), "edit" + str(i), (201, 409))
    )
    assert sum("id" in x for x in results) == 1 and get(lab, a, fault)["revision"] == 2
    results = parallel(
        lambda i: (
            finish(fault) if i else post(a, extend(fault, 2, 6), "race", (201, 409))
        )
    )
    closed = get(lab, a, fault)
    assert closed["state"] == "CLOSED" and closed["revision"] == (
        3 if "id" in results[0] else 2
    )
    post(a, change(fault, closed["revision"], "BREAKDOWN"), "late", 409)
    post(a, extend(rid, 5, 7), "last")
    finish(rid)
    post(a, extend(rid, 6, 8), "closed", 409)
    assert lab.call("reports/summary", a) == {"open": 0, "closed": 2}
    assert lab.sql("SELECT count(*) FROM event") == "6"
    # Contradictory external evidence is simulated only on this separate planned job.
    trouble = post(a, {**NEW, "equipment": "XN-02"}, "conflict")["id"]
    assign(trouble)
    post(a, extend(trouble, 1, 5), "valid")
    lab.sql(f"""INSERT INTO repair_plan_event(id,site,repair_id,action,actor,at_ms,reason,kind,previous_ms,due_ms,revision,sequence,extension_id)
        SELECT replace(gen_random_uuid()::text,'-',''),site,repair_id,action,actor,at_ms,reason||' conflict',kind,previous_ms,due_ms,revision+1,sequence,extension_id
        FROM repair_plan_event WHERE site='A' AND repair_id='{trouble}' AND action='EXTEND'""")
    held = get(lab, a, trouble)
    assert held["review"] and held["dueMs"] is None and len(held["history"]) == 3
    assert post(a, extend(trouble, 2, 6), "blocked", 409)["code"] == "REVIEW_REQUIRED"
    assert not get(lab, a, rid)["review"]
    finish(trouble)
    lab.clock(T + DAY - 1)
    a, b = lab.login("A-M"), lab.login("B-M")
    assert post(a, NEW, "new", 200) == pair[0]
    assert post(a, extend(rid, 5, 7), "last", 200)["revision"] == 6
    lab.clock(T + DAY)
    post(a, NEW, "new", 409)
    post(a, extend(rid, 5, 7), "last", 409)
    decision(lab, b, pending, code="B-001")
    assert len(get(lab, a, rid)["history"]) == 6 and not lab.v2("plan", b)["items"]
    post(a, {**NEW, "dueMs": T + DAY * 10}, "gone", 404)
    # Both commands contend on the same vehicle. Exactly one may commit.
    move = book(lab, a, "B", "XN-02")
    creation, transfer = parallel(
        lambda i: (
            decision(lab, b, move, code="B-XN-02", status=(200, 409))
            if i
            else post(a, {**NEW, "equipment": "XN-02"}, "plan-race", (201, 404))
        )
    )
    if "id" in creation:
        assert transfer["code"] == "OPEN_REPAIR"
        assert get(lab, a, creation["id"])["state"] == "REPORTED"
    else:
        assert "equipment" in transfer
        # The closed conflict fixture stays at the source site after transfer.
        assert [
            x["id"] for x in lab.v2("plan", a)["items"] if x["equipment"] == "XN-02"
        ] == [trouble]
    print(
        "J10 concurrent edits and close, replay -1/0 ms, transfer and local history OK",
        flush=True,
    )


def build_plan():
    node = APP / "node_modules"
    b3["run"](
        "node", node / "typescript/bin/tsc", "-p", WEB / "tsconfig.json", "--noEmit"
    )
    b3["run"](
        "node",
        node / "vite/bin/vite.js",
        "build",
        WEB,
        "--outDir",
        DIST / "plan",
        "--emptyOutDir",
    )


def browser(lab):
    probe = DIST / "plan-probe.js"
    script = (HERE / "plan_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as f:
        f.write("export function runPlan(accounts){\n" + script + "\n}")
    try:
        lab.accounts["catalogJourney"] = "plan"
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        probe.unlink()


def serve(lab):
    if not sys.stdout.isatty():
        raise RuntimeError("Use an interactive terminal")
    print(f"http://127.0.0.1:{lab.port}/plan/index.html", flush=True)
    for name in ("A-M", "B-M", "A-NV03"):
        print(name, lab.accounts[name], flush=True)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass


def trial(mode):
    lab = PlanLab()
    print("Run", b3["ID"], mode, flush=True)
    try:
        seed(lab, mode == "api")
        if mode == "api":
            verify(lab)
        elif mode == "web":
            browser(lab)
            rows = lab.v2("plan", lab.login("A-M"))["items"]
            assert len(rows) == 1
            item = rows[0]
            assert (
                item["state"] == "ASSIGNED"
                and item["version"] == 2
                and item["revision"] == 4
            )
            assert item["kind"] == "PLANNED" and item["assignee"] == "A-NV03"
            assert [x["action"] for x in item["history"]] == [
                "CREATE",
                "CONVERT",
                "CONVERT",
                "EXTEND",
            ]
            assert (
                item["history"][-1]["dueMs"]
                == item["dueMs"]
                > item["history"][0]["dueMs"]
            )
            assert lab.sql("SELECT count(*) FROM repair_plan_request") == "4"
            print(
                "J07-J10 Chrome one assigned repair, four changes and one extension",
                flush=True,
            )
        else:
            serve(lab)
        lab.sensitive_logs()
        print("Log check OK", flush=True)
    finally:
        lab.cleanup()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=["api", "web", "serve"])
    args = parser.parse_args()
    if args.only:
        b3["build"]()
        if args.only != "api":
            build_plan()
        trial(args.only)
    else:
        for mode in ("api", "web"):
            subprocess.run(
                [sys.executable, "-B", HERE / "plan_lab.py", "--only", mode],
                check=True,
            )
