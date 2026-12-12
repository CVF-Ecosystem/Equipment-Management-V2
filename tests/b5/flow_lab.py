"""B6-C1: real local sessions, generated PNG and isolated PostgreSQL."""

import argparse
import hashlib
import subprocess
import sys
import time

from catalog import APP, DIST, HERE, b3, base
from catalog_api import parallel
from catalog_preview import SAMPLE, generate, parse
from check_import import create, proposed
from import_lab import ImportLab, sql_source
from life_lab import T, assign, book, decision, history

WEB = APP / "web" / "flow"


def seed(lab, fixture, pages=False):
    lab.setup_empty()
    lab.sql(sql_source("life.sql"))
    if fixture:
        # Independent authorization list, never read roles from a spreadsheet.
        lab.sql("INSERT INTO catalog_approved_employee VALUES ('A','NV04','TECH')")
    lab.clock(T)
    lab.boot_import(fixture=fixture)
    for site in "AB":
        manager = lab.login(site + "-M")
        rows = parse(generate(SAMPLE))
        if site == "A":
            rows[2].append(["NV03", "Thợ chính"])
            if pages:
                rows[3].extend([[f"Z{i:02}", f"Xe {i}", "N01"] for i in range(25)])
            if fixture:
                rows[2].append(["NV04", "Thợ ca sau"])
        preview = proposed(lab, manager, {"tables": parse(generate(rows))})
        lab.v2("import/confirm", manager, preview)
        if site == "A":
            for person, _ in rows[2]:
                create(lab, site, person)
            assign(lab, manager, "A-NV01")


def evidence(lab, count):
    base["wait"](
        lambda: lab.sql("SELECT count(*) FROM jobs WHERE result='MATCH'") == "1"
    )
    assert lab.counts() == f"{count}|{3 * count}|{3 * count + 1}|1|1", lab.counts()
    rows = lab.sql("""SELECT r.id, string_agg(e.version||':'||e.action||':'||e.actor,',' ORDER BY e.version)
        FROM repair r JOIN event e ON (e.site,e.repair_id)=(r.site,r.id)
        WHERE r.site='A' AND r.equipment='001' AND r.version=3 AND r.state='CLOSED'
        AND r.work IS NOT NULL AND r.assignee='A-NV03' AND r.reporter='A-NV01'
        GROUP BY r.id""").splitlines()
    assert len(rows) == count and all(
        x.endswith("|1:REPORT:A-NV01,2:ASSIGN:A-M,3:CLOSE:A-NV03") for x in rows
    )
    assert lab.sql("""SELECT count(*) FROM event e JOIN request_result r ON
        (r.site,r.repair_id,r.version,r.actor)=(e.site,e.repair_id,e.version,e.actor)
        WHERE upper(r.operation)=e.action""") == str(3 * count)
    pid, digest, repair = lab.sql(
        "SELECT id,digest,repair_id FROM photo WHERE site='A' AND owner='A-NV01'"
    ).split("|")
    assert repair in [row.split("|")[0] for row in rows]
    image = lab.files / (pid + ".png")
    assert list(lab.files.glob("*.png")) == [image]
    assert hashlib.sha256(image.read_bytes()).hexdigest() == digest
    print(
        "F06",
        count,
        "closed, event order and actors, request versions, PNG digest and job matched",
        flush=True,
    )


def verify(lab):
    a, b, op, second, tech, other, admin = map(
        lab.login, ["A-M", "B-M", "A-NV01", "A-NV02", "A-NV03", "A-NV04", "A-D"]
    )

    def view(who):
        return lab.v2("workshop", who)

    def check(opened, closed):
        snap = view(a)
        vehicle = next(x for x in snap["assets"] if x["id"] == "001")
        assert vehicle["open"] == opened and vehicle["status"] == (
            "OPEN" if opened else "CHECK_RELEASE"
        )
        assert lab.call("reports/summary", a) == {"open": opened, "closed": closed}
        assert len(history(lab, a)) == len(snap["items"]) == opened + closed
        assert lab.call("reports/summary", b) == {"open": 0, "closed": 0}
        assert not view(b)["items"] and not history(lab, b)

    lab.v2("workshop", status=401)
    for who in (op, admin):
        lab.v2("workshop", who, status=403)
    assert sorted(view(a)["technicians"]) == ["A-NV03", "A-NV04"]
    empty = {"items": [], "technicians": [], "assets": []}
    assert view(other) == view(tech) == empty
    check(0, 0)
    call = lab.call
    png = b3["png"]()
    call("photos", op, png[:-3], "broken", 415)
    assert lab.counts() == "0|0|0|0|0"
    photo = call("photos", op, png, "photo", 201)
    assert call("photos", op, png, "photo") == photo
    body = {
        "equipmentId": "001",
        "description": "Đèn báo lỗi",
        "attachmentIds": [photo["id"]],
    }
    assign(lab, a, "A-NV02")
    call("repairs", second, body, "foreign", 409)
    assert lab.counts() == "0|0|1|1|0"
    assign(lab, a, "A-NV01")
    ticket = call("repairs", op, body, "first", 201)
    assert call("repairs", op, body, "first") == ticket
    assert (
        call("repairs", op, {**body, "description": "Lỗi khác"}, "first", 409)["code"]
        == "KEY_REUSED"
    )
    assign(lab, a, "A-NV02")
    call("repairs", op, body, "first", 404)
    assign(lab, a, "A-NV01")
    next_ticket = call(
        "repairs", op, {"equipmentId": "001", "description": "Còi hỏng"}, "second", 201
    )
    assert next_ticket["id"] != ticket["id"]
    check(2, 0)
    assert sorted(x["photos"] for x in view(a)["items"]) == [0, 1]
    print(
        "F02 F03 replay, independent keys, malformed and foreign PNG, permission loss OK",
        flush=True,
    )
    path = "repairs/" + ticket["id"]
    fix = {"version": 2, "work": "Đã thay đèn"}
    task = {"version": 1, "assignee": "A-NV03"}
    call(path + "/close", tech, fix, "early", 403)
    call(path + "/assign", b, task, "cross", 404)
    call(path + "/assign", a, task, "assign")
    assert view(other) == empty
    mine = view(tech)
    assert (
        not mine["assets"]
        and not mine["technicians"]
        and [x["id"] for x in mine["items"]] == [ticket["id"]]
    )
    call(path + "/close", other, fix, "wrong", 403)
    sessions = [tech, lab.login("A-NV03")]
    outcomes = parallel(
        lambda i: call(path + "/close", sessions[i], fix, "race" + str(i), (200, 409))
    )
    assert sorted(x.get("code", x.get("state")) for x in outcomes) == [
        "CLOSED",
        "STALE",
    ], outcomes
    check(1, 1)
    path = "repairs/" + next_ticket["id"]
    call(path + "/assign", a, task, "secondassign")
    call(path + "/close", tech, fix, "secondclose")
    check(0, 2)
    assert all(x["work"] == fix["work"] for x in view(a)["items"])
    lab.clock(T + 1)
    decision(lab, b, book(lab, a, "B"), code="B-001")
    assert not any(x["id"] == "001" for x in view(a)["assets"])
    assert view(tech) == empty
    assert len(history(lab, a)) == len(view(a)["items"]) == 2 and not view(b)["items"]
    print(
        "F04 F05 one close, remaining ticket, release check, same code and transfer isolation OK",
        flush=True,
    )
    evidence(lab, 2)


def build_flow():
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
        DIST / "flow",
        "--emptyOutDir",
    )


def browser(lab):
    probe = DIST / "flow-probe.js"
    script = (HERE / "flow_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as f:
        f.write("export function runFlow(accounts){\n" + script + "\n}")
    try:
        lab.accounts["catalogJourney"] = "flow"
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        probe.unlink()


def serve(lab):
    if not sys.stdout.isatty():
        raise RuntimeError("Use an interactive terminal")
    print(f"http://127.0.0.1:{lab.port}/flow/index.html", flush=True)
    for name in ("A-NV01", "A-M", "A-NV03"):
        print(name, lab.accounts[name], flush=True)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass


def trial(mode):
    lab = ImportLab()
    print("Run", b3["ID"], mode, flush=True)
    try:
        seed(lab, mode == "api", pages=mode == "web")
        if mode == "api":
            verify(lab)
        elif mode == "web":
            browser(lab)
            evidence(lab, 1)
            # Start with a proven single-ticket journey, then exceed one page.
            manager, op = lab.login("A-M"), lab.login("A-NV01")
            for i in range(25):
                assign(lab, manager, "A-NV01", f"Z{i:02}")
                lab.call(
                    "repairs",
                    op,
                    {"equipmentId": "001", "description": f"Phiếu {i}"},
                    f"page{i}",
                    201,
                )
            lab.accounts["pageTest"] = "second-page"
            try:
                browser(lab)
            finally:
                lab.accounts.pop("pageTest")
            print("Pagination OK: 26 assigned vehicles, 26 history records", flush=True)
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
                [sys.executable, "-B", HERE / "flow_lab.py", "--only", mode],
                check=True,
            )
