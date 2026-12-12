"""B6-C2 scoped journal, backlog and multi-ticket completion using local fixtures."""

import argparse
import json
from contextlib import closing
from http.client import HTTPConnection
import subprocess
import sys
from datetime import datetime, timedelta, timezone

from catalog import DIST, HERE, b3, base
from catalog_api import parallel
from check_import import create, ms
from flow_lab import build_flow, seed, serve
from import_lab import ImportLab, sql_source
from life_lab import assign, book, decision

MID = ms("2026-12-02T17:00:00Z")


class JournalLab(ImportLab):
    def journal(self, token, body, status, *, key):
        path = "journal"
        headers = {}
        if key is not None:
            headers["Idempotency-Key"] = key
        if token:
            headers["Authorization"] = "Bearer " + token
        if body is not None:
            headers["Content-Type"] = "application/json"
        with closing(HTTPConnection("127.0.0.1", self.port, timeout=10)) as c:
            c.request(
                "POST" if body is not None else "GET",
                "/v2/" + path,
                json.dumps(body) if body is not None else None,
                headers,
            )
            res = c.getresponse()
            raw = res.read()
            assert res.getheader("X-Request-Id"), (path, res.status)
            result = json.loads(raw)
            expected = status if isinstance(status, tuple) else (status,)
            assert res.status in expected, (
                path,
                res.status,
                expected,
                result.get("code"),
            )
            if res.status >= 400:
                assert result["code"]
            return result

    def boot_import(self, seed=True, fixture=True):
        self.sql(sql_source("journal.sql"))
        super().boot_import(seed, fixture)


def prepare(lab, fixture):
    seed(lab, fixture)
    if fixture:
        lab.clock(MID - 1)
    op = lab.login("A-NV01")
    manager = lab.login("A-M")
    ids = []
    for i in range(1, 6):
        ticket = lab.call(
            "repairs",
            op,
            {"equipmentId": "001", "description": f"Việc {i}" if i < 5 else "Chờ giao"},
            f"report{i}",
            201,
        )
        rid = ticket["id"]
        ids.append(rid)
        if i < 5:
            lab.call(
                f"repairs/{rid}/assign",
                manager,
                {
                    "version": 1,
                    "assignee": "A-NV04" if fixture and i == 4 else "A-NV03",
                },
                f"assign{i}",
            )
    return ids


def verify(lab, ids):
    a, b, tech, other, op, admin = map(
        lab.login, ["A-M", "B-M", "A-NV03", "A-NV04", "A-NV01", "A-D"]
    )

    def items(token):
        return {r["id"]: r for r in lab.v2("workshop", token)["items"]}

    def add(key, token, rid, status=201, text="Thay vòng đệm", **extra):
        return lab.journal(
            token, {"repairId": rid, "text": text, **extra}, status, key=key
        )

    def finish(token, rid):
        return lab.call(
            f"repairs/{rid}/close", token, {"version": 2, "work": "Xong"}, "close" + rid
        )

    first, second, third, fourth, last = ids
    assert (
        set(items(a)) == set(ids)
        and set(items(tech)) == set(ids[:3])
        and set(items(other)) == {fourth}
    )
    assert not items(b)
    assert all(r["openedMs"] == MID - 1 and r["notes"] == [] for r in items(a).values())
    add("missing", None, first, 401)
    for user in [a, op, admin, other]:
        add("no", user, first, 403)
    add("unassigned", tech, last, 403)
    bop = create(lab, "B", "NV01")
    assign(lab, b, "B-NV01")
    foreign = lab.call(
        "repairs", bop, {"equipmentId": "001", "description": "Khác nơi"}, "other", 201
    )
    add("foreign", tech, foreign["id"], 404)
    add(None, tech, first, 400)
    add("blank", tech, first, 400, text="  ")
    add("long", tech, first, 400, text="a" * 501)
    for key in ("actor", "site", "atMs"):
        add("forged", tech, first, 400, **{key: "fake"})
    assert lab.sql("SELECT count(*) FROM repair_note") == "0"
    left, right = parallel(lambda _: add("pair", tech, first, (201, 200)))
    assert left == right and left["atMs"] == MID - 1 and left["actor"] == "A-NV03"
    assert add("pair", tech, second, 409)["code"] == "KEY_REUSED"
    assert add("pair", tech, first, 409, text="Khác")["code"] == "KEY_REUSED"
    note = add("next", tech, first, text="Đo lại")
    lab.clock(MID)
    after = add("mid", tech, first, text="Kiểm tra")
    assert (
        items(tech)[first]["notes"] == items(a)[first]["notes"] == [left, note, after]
    )
    assert after["atMs"] == MID
    tz = timezone(timedelta(hours=7))
    assert [
        datetime.fromtimestamp(n["atMs"] / 1000, tz).day for n in [left, note, after]
    ] == [2, 2, 3]
    assert (
        lab.sql("SELECT count(*) FROM repair_note WHERE actor='A-NV03' AND site='A'")
        == "3"
    )
    assert items(a)[first]["version"] == 2
    print(
        "J01 J02 scopes, rejected fields, two same-time notes, midnight OK", flush=True
    )
    finish(tech, first)
    assert add("pair", tech, first, 200) == left
    assert add("new", tech, first, 409)["code"] == "STATE"
    race = parallel(
        lambda i: finish(tech, second) if i else add("race", tech, second, (201, 409))
    )
    assert race[1]["state"] == "CLOSED"
    if "id" in race[0]:
        assert items(a)[second]["notes"] == [race[0]]
    else:
        assert race[0]["code"] == "STATE" and items(a)[second]["notes"] == []
    add("after", tech, second, 409)
    lab.clock(MID - 1 + 86400000 - 1)
    tech = lab.login("A-NV03")
    assert add("pair", tech, first, 200) == left
    lab.clock(MID - 1 + 86400000)
    assert add("pair", tech, first, 409)["code"] == "RETRY_EXPIRED"
    a, b, other = map(lab.login, ["A-M", "B-M", "A-NV04"])
    add("move", tech, third)
    finish(tech, third)
    finish(other, fourth)
    lab.call(f"repairs/{last}/assign", a, {"version": 1, "assignee": "A-NV03"}, "last")
    finish(tech, last)
    decision(lab, b, book(lab, a, "B"), code="B-001")
    add("move", tech, third, 404)
    assert (
        not items(tech) and first not in items(b) and len(items(a)[first]["notes"]) == 3
    )
    print(
        "J03 write/close race, replay -1/0 ms, former access blocked, manager history retained",
        flush=True,
    )


def browser(lab):
    probe = DIST / "journal-probe.js"
    script = (HERE / "journal_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as f:
        f.write("export function runJournal(accounts){\n" + script + "\n}")
    try:
        lab.accounts["catalogJourney"] = "journal"
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        probe.unlink()
    assert lab.sql("SELECT count(*) FROM repair_note WHERE actor='A-NV03'") == "1"
    assert (
        lab.sql("SELECT count(*) FROM event WHERE action='CLOSE' AND actor='A-NV03'")
        == "4"
    )
    assert (
        lab.sql(
            "SELECT count(*) FROM repair WHERE state='REPORTED' AND description='Chờ giao'"
        )
        == "1"
    )
    assert lab.counts() == "5|13|13|0|0", lab.counts()
    manager = lab.login("A-M")
    assert lab.call("reports/summary", manager) == {"open": 1, "closed": 4}
    assert (
        next(x for x in lab.v2("workshop", manager)["assets"] if x["id"] == "001")[
            "status"
        ]
        == "OPEN"
    )
    print(
        "J04 four distinct closes, one open, one note and one event per change",
        flush=True,
    )


def trial(mode):
    lab = JournalLab()
    print("Run", b3["ID"], mode, flush=True)
    try:
        ids = prepare(lab, mode == "api")
        if mode == "api":
            verify(lab, ids)
        elif mode == "web":
            browser(lab)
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
            build_flow()
        trial(args.only)
    else:
        for mode in ("api", "web"):
            subprocess.run(
                [sys.executable, "-B", HERE / "journal_lab.py", "--only", mode],
                check=True,
            )
