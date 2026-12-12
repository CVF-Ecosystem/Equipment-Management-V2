"""F07-F09: reject negative duration without completing the linked cycle."""

from catalog import DIST, HERE, b3, base
from cycle_lab import CREATE, CycleLab, command
from flow_lab import build_flow, seed
from life_lab import T


def browser(lab):
    probe = DIST / "close-time-probe.js"
    script = (HERE / "close_time_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as out:
        out.write("export function runCloseTime(accounts){\n" + script + "\n}")
    try:
        lab.accounts["catalogJourney"] = "closeTime"
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        probe.unlink()


def trial():
    lab = CycleLab()
    print("Run", b3["ID"], flush=True)
    try:
        seed(lab, fixture=True)
        manager, tech, other, op = map(lab.login, ["A-M", "A-NV03", "A-NV04", "A-NV01"])
        opened = T + 1000
        lab.clock(opened)
        rid = lab.assigned(manager, "planned")
        cid = lab.cycle(manager, CREATE, "cycle")["id"]
        lab.cycle(manager, command(cid, 1, "LINK", repairId=rid), "link")
        path = f"repairs/{rid}/close"
        body = {"version": 2, "work": "Xong"}

        def snapshot():
            return (
                lab.sql("SELECT state,version,work,opened_ms,closed_ms FROM repair"),
                lab.counts(),
                lab.item(manager, cid),
                lab.call("reports/summary", manager),
            )

        lab.clock(opened - 1)
        before = snapshot()
        assert before[0] == f"ASSIGNED|2||{opened}|" and before[2]["repairId"] == rid
        lab.call(path, other, body, "wrong", 403)
        assert (
            lab.call(path, tech, {**body, "version": 1}, "old", 409)["code"] == "STALE"
        )
        assert lab.call(path, tech, body, "finish", 409)["code"] == "TIME_ORDER"
        browser(lab)
        assert snapshot() == before
        print(
            "F07 -1 ms rejected, unchanged ticket, counts, summary and cycle",
            flush=True,
        )

        lab.clock(opened)
        closed = lab.call(path, tech, body, "finish")
        after = snapshot()
        assert (
            closed["state"] == "CLOSED"
            and after[0] == f"CLOSED|3|Xong|{opened}|{opened}"
        )
        assert [h["action"] for h in after[2]["history"]] == [
            "CREATE",
            "LINK",
            "COMPLETE",
        ]
        assert after[2]["repairId"] is None
        lab.clock(opened - 1)
        assert lab.call(path, tech, body, "finish") == closed
        assert (
            lab.call(path, tech, {**body, "work": "Khác"}, "finish", 409)["code"]
            == "KEY_REUSED"
        )
        assert snapshot() == after

        lab.clock(opened)
        ticket = lab.call(
            "repairs",
            op,
            {"equipmentId": "001", "description": "Mẫu đột xuất"},
            "report",
            201,
        )
        second = "repairs/" + ticket["id"]
        lab.call(
            second + "/assign", manager, {"version": 1, "assignee": "A-NV03"}, "second"
        )
        lab.clock(opened - 1)
        assert (
            lab.call(second + "/close", tech, body, "finish2", 409)["code"]
            == "TIME_ORDER"
        )
        lab.clock(opened + 1)
        lab.call(second + "/close", tech, body, "finish2")
        assert lab.sql(
            "SELECT closed_ms-opened_ms FROM repair ORDER BY 1"
        ).splitlines() == ["0", "1"]
        assert lab.sql("SELECT count(*) FROM event WHERE action='CLOSE'") == "2"
        assert lab.call("reports/summary", manager) == {"open": 0, "closed": 2}
        lab.sensitive_logs()
        print("F08-F09 0 and +1 ms, replay, linked completion and logs OK", flush=True)
    finally:
        lab.cleanup()


if __name__ == "__main__":
    b3["build"]()
    build_flow()
    trial()
