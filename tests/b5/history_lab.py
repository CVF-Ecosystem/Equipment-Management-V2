"""F10-F13. Two authenticated views and closed repair intervals across New Year."""

import json

from catalog import DIST, HERE, b3, base
from flow_lab import build_flow, seed
from life_lab import ms
from queue_lab import QueueLab


def browser(lab, target):
    probe = DIST / "history-probe.js"
    script = (HERE / "history_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as out:
        out.write("export function runHistory(accounts){\n" + script + "\n}")
    try:
        lab.accounts.update(catalogJourney="history", target=target)
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        lab.accounts.pop("target", None)
        probe.unlink()


def trial():
    lab = QueueLab()
    print("Run", b3["ID"], flush=True)
    try:
        seed(lab, fixture=True)
        start = ms("2026-12-31T13:00:00Z")

        def clock(hours):
            lab.clock(start + hours * 3600000)

        def report(name):
            return lab.call(
                "repairs",
                lab.login("A-NV01"),
                {"equipmentId": "001", "description": name},
                name,
                201,
            )["id"]

        def assign(rid):
            lab.call(
                "repairs/" + rid + "/assign",
                lab.login("A-M"),
                {"version": 1, "assignee": "A-NV03"},
                "assign" + rid,
            )

        def close(rid):
            lab.call(
                "repairs/" + rid + "/close",
                lab.login("A-NV03"),
                {"version": 2, "work": "Xong"},
                "close" + rid,
            )

        clock(0)
        outer = report("outer")
        assign(outer)
        clock(5)
        inner = report("inner")
        assign(inner)
        clock(6)
        close(inner)
        clock(7)
        close(outer)
        target = report("conflict")
        browser(lab, target)
        assert lab.counts() == "3|8|8|0|0"
        manager = lab.login("A-M")
        view = lab.v2("workshop", manager)
        assert lab.call("reports/summary", manager) == {"open": 1, "closed": 2}
        assert lab.v2("workshop", lab.login("B-M"))["items"] == []
        tech = lab.v2("workshop", lab.login("A-NV03"))["items"]
        assert len(tech) == 3 and all(
            "events" not in row and "closedMs" not in row for row in tech
        )
        expected = json.loads(
            lab.sql("""SELECT json_object_agg(r.id,json_build_object(
        'openedMs',r.opened_ms,'closedMs',r.closed_ms,'events',(
        SELECT json_agg(json_build_object('actor',ev.actor,'action',ev.action,'version',ev.version,
        'atMs',ev.occurred_ms,'name',e.display_name) ORDER BY ev.version)
        FROM event ev JOIN employee e ON (e.site,e.member_id)=(ev.site,ev.actor)
        WHERE ev.site=r.site AND ev.repair_id=r.id)))
        FROM repair r WHERE r.site='A' AND r.equipment='001'""")
        )
        assert set(expected) == {outer, inner, target}
        for row in view["items"]:
            assert all(row[key] == value for key, value in expected[row["id"]].items())
        assert expected[outer]["closedMs"] - expected[outer]["openedMs"] == 7 * 3600000
        assert expected[inner]["closedMs"] - expected[inner]["openedMs"] == 3600000
        assert (
            lab.sql("SELECT assignee FROM repair WHERE description='conflict'")
            == "A-NV03"
        )
        lab.sensitive_logs()
        print(
            "F10-F13 stale assignment, scoped history, 420/240/180 min and logs OK",
            flush=True,
        )
    finally:
        lab.cleanup()


if __name__ == "__main__":
    b3["build"]()
    build_flow()
    trial()
