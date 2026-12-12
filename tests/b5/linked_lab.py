"""G05-G08: a planned repair across two restarted local Chrome profiles."""

from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

from cycle_lab import (
    CREATE, DIST, HERE, T, CycleLab, b3, base, build_cycle, build_flow,
    build_plan, command, seed,
)


def exercise(lab, root):
    def visit(page, user, **details):
        field = page == "flow"
        profile = root / ("field" if field else "office")
        profile.mkdir(exist_ok=True)
        accounts = dict(catalogJourney="linked", page=page, user=user,
                        viewport="390" if field else "1200", **details)
        accounts[user] = lab.accounts[user]
        print(profile.name, page, flush=True)
        base["browser"](SimpleNamespace(home=profile, port=lab.port,
                                        accounts=accounts, counts=lab.counts))

    visit("plan", "A-M")
    manager = lab.login("A-M")
    (ticket,) = lab.v2("plan", manager)["items"]
    rid = ticket["id"]
    assert ticket["kind"] == "PLANNED" and ticket["assignee"] == "A-NV03"
    assert ticket["state"] == "ASSIGNED" and ticket["version"] == 2
    assert ticket["history"][0]["reason"] == "G05 Lập kế hoạch"

    cid = lab.cycle(manager, CREATE, "service")["id"]
    overhaul = dict(CREATE, kind="OVERHAUL", months=12)
    oid = lab.cycle(manager, overhaul, "overhaul")["id"]
    before = lab.item(manager, oid)
    visit("cycle", "A-M", cid=cid, rid=rid, closed=False)
    linked = lab.item(manager, cid)
    assert linked["repairId"] == rid and linked["revision"] == 2
    lab.cycle(manager, command(cid, 2, "ADJUST", months=2, hours=120), "locked", 409)

    # Cross local midnight. Log in again after advancing the fixture clock.
    closed_at = T + 18 * 3600000
    lab.clock(closed_at)
    lab.call(f"repairs/{rid}/close", lab.login("A-NV04"),
             {"version": 2, "work": "Không được giao"}, "wrong-tech", 403)
    manager = lab.login("A-M")
    assert lab.item(manager, cid)["history"] == linked["history"]
    assert lab.call("reports/summary", manager) == {"open": 1, "closed": 0}
    visit("flow", "A-NV03")
    visit("cycle", "A-M", cid=cid, rid=rid, closed=True)

    after = lab.item(manager, cid)
    assert after["repairId"] is None and after["completed"] == "2026-12-03"
    assert after["due"]["date"] == "2027-01-03" and after["due"]["confirmHours"]
    assert [h["action"] for h in after["history"]] == ["CREATE", "LINK", "COMPLETE"]
    last = after["history"][-1]
    assert last["actor"] == "A-NV03" and last["atMs"] == closed_at
    assert last["reason"] == "G07 Đã bảo dưỡng"
    assert lab.item(manager, oid) == before
    assert lab.call("reports/summary", manager) == {"open": 0, "closed": 1}
    assert lab.sql("SELECT count(*) FROM event WHERE action='CLOSE'") == "1"
    outsider = lab.login("B-M")
    for view in ("plan", "cycle"):
        assert not lab.v2(view, outsider)["items"]


def trial():
    lab = CycleLab()
    print("Run", b3["ID"], flush=True)
    try:
        seed(lab, fixture=True)
        probe = DIST / "linked-probe.js"
        script = (HERE / "linked_journey.js").read_text(encoding="utf-8-sig")
        with probe.open("x", encoding="utf8") as out:
            out.write("export function runLinked(accounts){\n" + script + "\n}")
        try:
            with TemporaryDirectory(dir=lab.home, prefix="profiles-") as profiles:
                exercise(lab, Path(profiles))
        finally:
            probe.unlink()
        lab.sensitive_logs()
        print("G05-G08 planned repair, linked service and isolated overhaul OK")
    finally:
        lab.cleanup()


if __name__ == "__main__":
    b3["build"]()
    build_flow()
    build_plan()
    build_cycle()
    trial()
