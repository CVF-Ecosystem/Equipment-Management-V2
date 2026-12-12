"""J11–J14: exercise the live local schedule, repair and assignment routes."""

import argparse
import subprocess
import sys
import time

from catalog import APP, DIST, HERE, b3, base
from catalog_api import parallel
from flow_lab import build_flow, seed
from import_lab import ImportLab, sql_source
from life_lab import T, book, decision
from plan_lab import DAY, NEW, PlanLab, build_plan, change, extend

WEB = APP / "web" / "cycle"
WHY = "Theo dõi ca mẫu"
CREATE = {
    "action": "CREATE",
    "equipment": "001",
    "system": "Động cơ",
    "kind": "SERVICE",
    "job": "Kiểm tra định kỳ",
    "months": 1,
    "hours": 100,
    "completed": "2026-11-02",
    "completedMeter": 110,
    "currentMeter": 150,
    "reason": WHY,
}


class CycleLab(PlanLab):
    def boot_import(self, seed=True, fixture=True):
        if seed:
            for schema in ("journal.sql", "plan.sql", "cycle.sql"):
                self.sql(sql_source(schema))
        ImportLab.boot_import(self, seed, fixture)

    def cycle(self, user, body, key, status=201):
        return self.post(user, body, key, status, path="/v2/cycle")

    def item(self, user, cid):
        return next(i for i in self.v2("cycle", user)["items"] if i["id"] == cid)

    def assigned(self, user, key):
        rid = self.post(user, NEW, key)["id"]
        self.call(
            f"repairs/{rid}/assign",
            user,
            {"version": 1, "assignee": "A-NV03"},
            "assign" + rid,
        )
        return rid


def command(i, n, action, **data):
    return dict(id=i, revision=n, action=action, reason=WHY, **data)


def verify(lab):
    a, b, op, tech, admin = map(lab.login, ["A-M", "B-M", "A-NV01", "A-NV03", "A-D"])
    send = lab.cycle
    for who, status in [(None, 401), (op, 403), (tech, 403), (admin, 403)]:
        lab.v2("cycle", who, status=status)
        send(who, CREATE, "blocked", status)
    for patch in [
        {"reason": " "},
        {"actor": "A-M"},
        {"site": "B"},
        {"system": " "},
        {"kind": "other"},
        {"months": 1.2},
        {"hours": 0},
        {"hours": True},
        {"currentMeter": 1.005},
        {"completed": "2026-02-29"},
        {"months": None, "hours": None},
    ]:
        send(a, {**CREATE, **patch}, "bad", 400)
    send(a, CREATE, None, 400)
    send(a, {**CREATE, "completed": "2026-12-03"}, "future", (400, 409))
    assert lab.v2("cycle", a)["today"] == "2026-12-02"
    # Two different descriptions must not create two independent service cycles.
    inputs = [CREATE, {**CREATE, "system": "  động    CƠ  ", "job": "Thay mô tả"}]
    pair = parallel(lambda i: send(a, inputs[i], "new" + str(i), (201, 409)))
    (winner,) = [i for i, row in enumerate(pair) if "id" in row]
    cid = pair[winner]["id"]
    assert pair[winner]["revision"] == 1
    assert len(lab.v2("cycle", a)["items"]) == 1
    send(a, {**inputs[winner], "reason": "Khác"}, "new" + str(winner), 409)
    send(b, command(cid, 1, "ADJUST", months=2, hours=100), "foreign", 404)
    foreign = send(b, CREATE, "foreign")["id"]
    assert foreign != cid and len(lab.v2("cycle", b)["items"]) == 1
    over = {**CREATE, "kind": "OVERHAUL", "months": 12}
    pair = parallel(lambda _: send(a, over, "over", (201, 200)))
    assert pair[0] == pair[1]
    oid = pair[0]["id"]
    assert oid != cid and len(lab.v2("cycle", a)["items"]) == 2
    print(
        "J11 local roles, canonical duplicates, separate sites and overhaul OK",
        flush=True,
    )

    def state():
        return lab.item(a, cid)

    def check(n, status, **fields):
        row = state()
        assert row["revision"] == n and len(row["history"]) == n
        due = row["due"]
        assert due["status"] == status and all(
            due[k] == v for k, v in fields.items()
        ), due

    check(1, "DUE", byDate=True, byHours=False, date="2026-12-02", meter=210)

    def step(n, action, **data):
        assert (
            send(a, command(cid, n, action, **data), "step" + str(n))["revision"]
            == n + 1
        )

    step(1, "READ", currentMeter=1, changed=True)
    check(2, "DUE", confirmHours=True, byDate=True)
    step(2, "ADJUST", months=2, hours=100)
    check(3, "CONFIRM_HOURS", date="2027-01-02")
    step(3, "READ", currentMeter=200, changed=False)
    check(4, "CONFIRM_HOURS", confirmHours=True)
    step(4, "CONFIRM", currentMeter=0.1, elapsed=99.8)
    check(5, "NOT_DUE", meter=0.3)
    step(5, "READ", currentMeter=0.3, changed=False)
    check(6, "DUE", byHours=True, byDate=False)
    step(6, "READ", currentMeter=0.2, changed=False)
    check(7, "CONFIRM_HOURS")
    step(7, "CONFIRM", currentMeter=7, elapsed=101)
    check(8, "DUE", byHours=True)
    step(8, "READ", currentMeter=None, changed=False)
    check(9, "CONFIRM_HOURS")
    step(9, "CONFIRM", currentMeter=20, elapsed=70)
    check(10, "NOT_DUE", meter=50)
    # The second replacement has a higher reading. It must still latch review.
    step(10, "READ", currentMeter=80, changed=True)
    check(11, "CONFIRM_HOURS", confirmHours=True)
    step(11, "CONFIRM", currentMeter=80, elapsed=75)
    check(12, "NOT_DUE", meter=105)
    send(a, command(cid, 9, "ADJUST", months=1, hours=5), "stale", 409)
    before = state()
    lab.shutdown()
    lab.boot_import(seed=False)
    a, b, tech = map(lab.login, ["A-M", "B-M", "A-NV03"])
    assert state() == before
    print(
        "J12 calendar, replacement, missing/decreasing and fractional meters, restart OK",
        flush=True,
    )

    rid = lab.assigned(a, "planned")
    other = lab.assigned(a, "another")
    pending = book(lab, a, "B")
    assert rid in [r["id"] for r in lab.v2("cycle", a)["repairs"]]
    send(a, command(oid, 1, "COMPLETE", repairId=rid), "fake", 400)
    linked = command(oid, 1, "LINK", repairId=rid)
    results = parallel(lambda i: send(a, linked, "link" + str(i), (201, 409)))
    assert sum("id" in r for r in results) == 1
    assert lab.item(a, oid)["repairId"] == rid
    assert rid not in [r["id"] for r in lab.v2("cycle", a)["repairs"]]
    send(a, command(cid, 12, "LINK", repairId=rid), "twice", 409)
    send(a, command(oid, 2, "LINK", repairId=other), "other", 409)
    send(a, command(oid, 2, "ADJUST", months=4, hours=200), "blocked", 409)
    lab.post(a, change(rid, 1, "BREAKDOWN"), "convert", 409)
    lab.post(a, extend(rid, 1, 5), "extend")
    lab.journal(tech, {"repairId": rid, "text": "Đã kiểm tra"}, 201, key="progress")
    assert decision(lab, b, pending, code="B-001", status=409)["code"] == "OPEN_REPAIR"
    # A close after midnight in Viet Nam must use the local completion date.
    lab.clock(T + 18 * 3600000)
    a, b, tech = map(lab.login, ["A-M", "B-M", "A-NV03"])

    def finish(ticket):
        return lab.call(
            f"repairs/{ticket}/close",
            tech,
            {"version": 2, "work": "Đã hoàn tất"},
            "end" + ticket,
        )

    finish(other)
    assert lab.item(a, oid)["revision"] == 2
    assert finish(rid) == finish(rid)
    row = lab.item(a, oid)
    assert row["repairId"] is None and row["completed"] == "2026-12-03"
    assert row["due"]["date"] == "2027-12-03" and row["due"]["confirmHours"]
    assert [h["action"] for h in row["history"]] == ["CREATE", "LINK", "COMPLETE"]
    last = row["history"][-1]
    assert (
        last["actor"] == "A-NV03"
        and last["reason"] == "Đã hoàn tất"
        and last["atMs"] == T + 18 * 3600000
    )
    assert (
        state()["history"] == before["history"]
        and state()["completed"] == before["completed"]
    )
    assert all(
        h["reason"] == WHY and h["actor"] == "A-M" and h["atMs"] == T
        for h in state()["history"]
    )
    assert [h["revision"] for h in state()["history"]] == list(range(1, 13))
    send(a, command(oid, 3, "CONFIRM", currentMeter=25, elapsed=0), "fresh")
    assert lab.item(a, oid)["due"]["meter"] == 125
    print(
        "J13 concurrent links, blocked adjustment, isolated overhaul close after local midnight OK",
        flush=True,
    )
    # Closing while linking must not leave a dangling job.
    calendar = {
        **CREATE,
        "system": "Khung",
        "completed": "2026-10-31",
        "hours": None,
        "completedMeter": None,
        "currentMeter": None,
    }
    sid = send(a, calendar, "calendar")["id"]
    assert lab.item(a, sid)["due"]["date"] == "2026-11-30"
    send(a, {**calendar, "system": "Ｋhung"}, "nfkc", 409)
    racer = lab.assigned(a, "racer")
    result, _ = parallel(
        lambda i: (
            finish(racer)
            if i
            else send(a, command(sid, 1, "LINK", repairId=racer), "race", (201, 409))
        )
    )
    raced = lab.item(a, sid)
    assert raced["repairId"] is None and not raced["due"]["confirmHours"]
    if "id" in result:
        assert raced["revision"] == 3 and raced["due"]["date"] == "2027-01-03"
    else:
        assert raced["revision"] == 1 and raced["due"]["date"] == "2026-11-30"
    lab.clock(T + DAY - 1)
    a, b = map(lab.login, ["A-M", "B-M"])
    assert send(a, over, "over", 200) == pair[0]
    lab.clock(T + DAY)
    send(a, over, "over", 409)
    decision(lab, b, pending, code="B-001")
    send(a, command(cid, 12, "ADJUST", months=3, hours=5), "gone", (404, 409))
    assert state()["history"] == before["history"]
    assert [item["id"] for item in lab.v2("cycle", b)["items"]] == [foreign]
    assert (
        int(lab.sql("SELECT count(*) FROM maintenance_cycle_event WHERE site='A'"))
        == 16 + raced["revision"]
    )
    print("J14 24h -1/0 ms, source history and transfer isolation OK", flush=True)


def build_cycle():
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
        DIST / "cycle",
        "--emptyOutDir",
    )


def browser(lab):
    probe = DIST / "cycle-probe.js"
    script = (HERE / "cycle_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as f:
        f.write("export function runCycle(accounts){\n" + script + "\n}")
    try:
        lab.accounts["catalogJourney"] = "cycle"
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        probe.unlink()


def serve(lab):
    if not sys.stdout.isatty():
        raise RuntimeError("Use an interactive terminal")
    print(f"http://127.0.0.1:{lab.port}/cycle/index.html", flush=True)
    for page in ("plan", "flow"):
        print(f"http://127.0.0.1:{lab.port}/{page}/index.html", flush=True)
    for name in ("A-M", "B-M", "A-NV03"):
        print(name, lab.accounts[name], flush=True)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass


def trial(mode):
    lab = CycleLab()
    print("Run", b3["ID"], mode, flush=True)
    try:
        # All three modes share the same day and sample deadline.
        seed(lab, fixture=True)
        if mode == "api":
            verify(lab)
        else:
            rid = lab.assigned(lab.login("A-M"), "demo")
            if mode == "web":
                browser(lab)
                (item,) = lab.v2("cycle", lab.login("A-M"))["items"]
                assert (
                    item["repairId"] == rid and item["history"][-1]["action"] == "LINK"
                )
                assert [r["action"] for r in item["history"]] == [
                    "CREATE",
                    "READ",
                    "READ",
                    "CONFIRM",
                    "ADJUST",
                    "LINK",
                ]
                assert item["revision"] == 6 and item["due"]["meter"] == 25
                assert item["due"]["byDate"] and not item["due"]["byHours"]
                lab.call(
                    f"repairs/{rid}/close",
                    lab.login("A-NV03"),
                    {"version": 2, "work": "Hoàn tất bảo dưỡng"},
                    "close-demo",
                )
                lab.accounts["completedTicket"] = rid
                try:
                    browser(lab)
                finally:
                    lab.accounts.pop("completedTicket", None)
                print(
                    "J14 Chrome persisted schedule and linked assigned repair OK",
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
            build_cycle()
        if args.only == "serve":
            build_plan()
            build_flow()
        trial(args.only)
    else:
        for mode in ("api", "web"):
            subprocess.run(
                [sys.executable, "-B", HERE / "cycle_lab.py", "--only", mode],
                check=True,
            )
