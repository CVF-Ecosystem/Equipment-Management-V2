"""Synthetic end-to-end lifecycle and backup tests on isolated PostgreSQL instances."""

import argparse
import hashlib
import runpy
import shutil
import subprocess
import sys
import time

from catalog import APP, DIST, HERE, b3, base, build_qr
from catalog_api import parallel
from catalog_preview import SAMPLE, generate, parse
from check_import import create, ms, proposed
from import_lab import ImportLab, sql_source

LONG = "M" * 81

T = ms("2026-12-02T00:00:00Z")
REASON = "Kiểm tra bàn giao ca"
WEB = APP / "web" / "life"


def seed(lab, fixture):
    lab.setup_empty()
    lab.sql(sql_source("life.sql"))
    lab.clock(T)
    lab.boot_import(fixture=fixture)
    for site in "ABC":
        person = lab.login(site + "-M")
        rows = parse(generate(SAMPLE))
        if site == "A":
            if fixture:
                rows[3].append([LONG, "Xe mã dài", "N01"])
            rows[2].append(["NV03", "Kỹ thuật viên mẫu"])
        payload = {"tables": parse(generate(rows))}
        preview = proposed(lab, person, payload)
        lab.v2("import/confirm", person, preview)
        for employee, _ in rows[2]:
            create(lab, site, employee)
    assert lab.sql("SELECT count(*) FROM life_period") == ("7" if fixture else "6")


def asset(lab, token, eq="001"):
    return next(x for x in lab.v2("life", token)["assets"] if x["id"] == eq)


def current(lab, token, eq="001"):
    return any(x["id"] == eq for x in lab.call("equipment", token)["items"])


def history(lab, token, eq="001"):
    return lab.call("equipment/" + eq + "/repairs", token)["items"]


def book(lab, manager, target, eq="001", status=200):
    item = asset(lab, manager, eq)
    return lab.v2(
        "life/propose",
        manager,
        {
            "equipment": eq,
            "version": item["version"],
            "kind": "TRANSFER" if target else "RETIRE",
            "target": target,
            "reason": REASON,
        },
        status,
    ).get("id")


def decision(lab, user, rid, action="ACCEPT", code=None, status=200):
    data = {"id": rid, "action": action, "reason": REASON}
    if code is not None:
        data["code"] = code
    return lab.v2("life/decide", user, data, status)


def assign(lab, user, member, eq="001", status=200):
    return lab.v2(
        "life/assign",
        user,
        {
            "equipment": eq,
            "member": member,
            "version": asset(lab, user, eq)["version"],
            "reason": REASON,
        },
        status,
    )


def close(lab, manager, tech, ticket):
    path = "repairs/" + ticket["id"]
    lab.call(
        path + "/assign",
        manager,
        {"version": 1, "assignee": "A-NV03"},
        "assign-" + ticket["id"],
    )
    lab.call(
        path + "/close",
        tech,
        {"version": 2, "work": "Hoàn thành kiểm tra"},
        "end-" + ticket["id"],
    )


def snapshot(lab):
    tables = lab.sql(
        "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1"
    ).splitlines()
    assert all(name.replace("_", "").isalnum() for name in tables)
    # Compute digests in PostgreSQL. No password hashes or session data leave the DB as text.
    query = " UNION ALL ".join(
        f"""SELECT '{name}', encode(sha256(convert_to(coalesce(string_agg(row_to_json(r)::text,''
        ORDER BY row_to_json(r)::text),''),'UTF8')),'hex') FROM "{name}" r"""
        for name in tables
    )
    return dict(line.split("|") for line in lab.sql(query).splitlines())


def pictures(lab):
    return {
        p.name: hashlib.sha256(p.read_bytes()).hexdigest()
        for p in lab.files.glob("*.png")
    }


def restore(lab, manager, qr, ticket):
    lab.shutdown()
    before = snapshot(lab)
    photos = pictures(lab)
    assert (
        len(photos) == 1
        and lab.sql("SELECT count(*) FROM jobs WHERE result='MATCH'") == "1"
    )
    dump = lab.compose("exec", "-T", "db", "pg_dump", "-U", "b3", "-Fc", "-d", lab.db)
    # A new run ID gives a second test project, port, files and database password.
    fresh = runpy.run_path(str(HERE / "run.py"))
    other = fresh["Trial"]("test")
    assert other.project != lab.project and other.files != lab.files
    other.accounts = lab.accounts.copy()
    try:
        other.setup(dump)
        for name in photos:
            shutil.copyfile(lab.files / name, other.files / name)
        assert snapshot(other) == before and pictures(other) == photos
        other.clock(T + 10000)
        other.sql(
            f"UPDATE identity_session SET revoked_ms={T + 10000} WHERE revoked_ms IS NULL"
        )
        other.identity(seed=False)
        other.deny(manager)
        a = other.login("A-M")
        b = other.login("B-M")
        assert asset(other, a)["lifecycle"] == "RETIRED"
        assert other.v2("lookup", a, qr)["lifecycle"] == "RETIRED"
        other.v2("lookup", b, qr, 404)
        assert ticket["id"] in [x["id"] for x in history(other, a)]
        assert not history(other, b)
        assert not current(other, other.login("A-NV01"))
        other.sensitive_logs()
        print(
            "C10",
            fresh["b3"]["ID"],
            len(before),
            "tables matched, PNG SHA256 matched, old session rejected, QR/history checked",
            flush=True,
        )
    finally:
        other.cleanup()


def verify(lab):
    api = lab.v2
    a, b, c = (lab.login(s + "-M") for s in "ABC")
    one, two, tech = (lab.login("A-NV0" + str(n)) for n in (1, 2, 3))
    api("life", status=401)
    for user in [one, tech, lab.login("A-D")]:
        api("life", user, status=403)
        for path in ("propose", "assign", "decide"):
            api("life/" + path, user, {}, 403)
    first_page = lab.call("equipment?limit=1", a)
    middle = lab.call("equipment?limit=1&cursor=" + first_page["nextCursor"], a)
    last = lab.call("equipment?limit=1&cursor=" + middle["nextCursor"], a)
    long_key = next(x["id"] for x in api("life", a)["assets"] if x["code"] == LONG)
    assert [p["items"][0]["code"] for p in (first_page, middle, last)] == [
        "001",
        long_key,
        "XN-02",
    ]
    assert "nextCursor" not in last
    qr = api("qr", a, {"equipment": "001"})
    assert current(lab, one) and not current(lab, two)
    assign(lab, a, "B-NV02", status=404)
    prior = {"equipmentId": "001", "description": "Trước đổi người"}
    first = lab.call("repairs", one, prior, "before", 201)
    close(lab, a, tech, first)
    stale = asset(lab, a)["version"]
    lab.clock(T + 1)
    assign(lab, a, "A-NV02")
    assert not current(lab, one) and current(lab, two)
    lab.call("repairs", one, prior, "before", 404)
    assert (
        lab.sql(
            "SELECT count(*) FROM catalog_assignment WHERE site='A' AND equipment='001' AND starts_ms>"
            + str(T)
            + " AND cancelled_ms IS NOT NULL"
        )
        == "1"
    )
    api(
        "life/assign",
        a,
        {"equipment": "001", "member": "A-NV01", "version": stale, "reason": REASON},
        409,
    )
    lab.clock(T + 2)
    assert not current(lab, one) and current(lab, two)
    for start in (T + 2, T + 500):
        api(
            "grants",
            a,
            {
                "member": "A-NV01",
                "equipment": "001",
                "startMs": start,
                "endMs": T + 1000000,
                "reason": REASON,
            },
            201,
        )
    assert current(lab, one)
    assign(lab, a, "A-NV02")
    assert current(lab, one)
    print(
        "C06 role, scope, stale version, boundary -1/0/+1, independent grant OK",
        flush=True,
    )
    for who, action in [(a, "CANCEL"), (b, "REJECT")]:
        rid = book(lab, a, "B")
        book(lab, a, None, status=409)
        decision(lab, who, rid, action)
        decision(lab, who, rid, action, status=409)
        assert current(lab, two)
    rid = book(lab, a, None)
    decision(lab, a, rid, "CANCEL")
    photo = lab.call("photos", two, b3["png"](), "photo", 201)
    report = {
        "equipmentId": "001",
        "description": "Hỏng mẫu",
        "attachmentIds": [photo["id"]],
    }
    ticket = lab.call("repairs", two, report, "incident", 201)
    rid = book(lab, a, "B")
    decision(lab, a, rid, code="B-001", status=403)
    decision(lab, c, rid, code="B-001", status=404)
    assert decision(lab, b, rid, code="B-001", status=409)["code"] == "OPEN_REPAIR"
    assert current(lab, two) and asset(lab, a)["lifecycle"] == "ACTIVE"
    close(lab, a, tech, ticket)
    decision(lab, b, rid, code=" 001 ", status=409)
    assert api("lookup", a, qr)["id"] == "001"
    lab.clock(T + 3)
    results = parallel(lambda _: decision(lab, b, rid, code="B-001", status=(200, 409)))
    assert sum("equipment" in x for x in results) == 1
    moved = next(x["equipment"] for x in results if "equipment" in x)
    assert api("lookup", b, qr) == {"id": moved, "code": "B-001", "lifecycle": "ACTIVE"}
    assert api("qr", b, {"equipment": moved}) == qr
    api("lookup", a, qr, 404)
    lab.call("repairs", two, report, "incident", 404)
    lab.call("equipment/001/repairs", two, status=404)
    assert not current(lab, a) and not current(lab, one)
    assert ticket["id"] in [x["id"] for x in history(lab, a)] and not history(
        lab, b, moved
    )
    assert not current(lab, lab.login("B-NV01"), moved)
    lab.clock(T + 4)
    back = book(lab, b, "A", moved)
    decision(lab, a, back, code="WRONG", status=409)
    assert decision(lab, a, back, code="001")["equipment"] == "001"
    lab.clock(T + 501)
    assert not current(lab, one) and not current(lab, two)
    assert api("lookup", a, qr)["code"] == "001" and not current(lab, b, moved)
    assert (
        lab.sql("SELECT count(*) FROM life_period WHERE site='A' AND equipment='001'")
        == "2"
    )
    print(
        "C07 open ticket, collision, cancellation, rejection, parallel accept, return, QR and history OK",
        flush=True,
    )
    assign(lab, a, "A-NV02")
    long_id = next(x["id"] for x in api("life", a)["assets"] if x["code"] == LONG)
    assign(lab, a, "A-NV02", long_id)
    move = book(lab, a, "B", long_id)
    decision(lab, b, move, code="\u0085", status=400)
    lab.clock(T + 502)
    race = parallel(
        lambda i: (
            decision(lab, b, move, code="long", status=(200, 409))
            if i
            else lab.call(
                "repairs",
                two,
                {"equipmentId": long_id, "description": "Tranh chấp chuyển"},
                "move-race",
                (201, 404),
            )
        )
    )
    if "id" in race[0]:
        assert race[1]["code"] == "OPEN_REPAIR"
        close(lab, a, tech, race[0])
        race[1] = decision(lab, b, move, code="long")
    returned = book(lab, b, "A", race[1]["equipment"])
    lab.clock(T + 503)
    assert decision(lab, a, returned, code=LONG)["equipment"] == long_id
    assign(lab, a, "A-NV02", long_id)
    opened = lab.call(
        "repairs",
        two,
        {"equipmentId": long_id, "description": "Đang mở"},
        "long-open",
        201,
    )
    pending = book(lab, a, None, long_id)
    assert decision(lab, a, pending, status=409)["code"] == "OPEN_REPAIR"
    close(lab, a, tech, opened)
    lab.clock(T + 504)
    decision(lab, a, pending)
    retire = book(lab, a, None)
    body = {"equipmentId": "001", "description": "Thử cạnh tranh"}
    lab.clock(T + 505)
    results = parallel(
        lambda i: (
            decision(lab, a, retire, status=(200, 409))
            if i
            else lab.call("repairs", two, body, "race", (201, 404))
        )
    )
    if "id" in results[0]:
        assert results[1]["code"] == "OPEN_REPAIR"
        close(lab, a, tech, results[0])
        decision(lab, a, retire)
    else:
        assert "equipment" in results[1]
    assert not current(lab, a) and not current(lab, two)
    assert api("lookup", a, qr)["lifecycle"] == "RETIRED"
    api("lookup", two, qr, 404)
    lab.call("equipment/001/repairs", tech, status=404)
    lab.call("repairs", two, body, "after", 404)
    assert lab.sql("SELECT count(*) FROM repair WHERE state<>'CLOSED'") == "0"
    assert history(lab, a) and lab.sql("SELECT count(*) FROM photo") == "1"
    assert lab.sql("SELECT count(*) FROM life_event") != "0"
    base["wait"](
        lambda: lab.sql("SELECT count(*) FROM jobs WHERE result='MATCH'") == "1"
    )
    print("C08 C09 retirement vs report, QR, history and image OK", flush=True)
    restore(lab, a, qr, ticket)


def build_life():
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
        DIST / "life",
        "--emptyOutDir",
    )


def browser(lab):
    probe = DIST / "life-probe.js"
    script = (HERE / "life_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as f:
        f.write("export function runLife(accounts){\n" + script + "\n}")
    try:
        lab.accounts["catalogJourney"] = "life"
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        probe.unlink()


def serve(lab):
    if not sys.stdout.isatty():
        raise RuntimeError("Use an interactive terminal")
    print(f"http://127.0.0.1:{lab.port}/life/index.html", flush=True)
    for name in ("A-M", "B-M", "C-M"):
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
        seed(lab, mode == "api")
        if mode == "api":
            verify(lab)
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
            build_qr()
            build_life()
        trial(args.only)
    else:
        for mode in ("api", "web"):
            subprocess.run(
                [sys.executable, "-B", HERE / "life_lab.py", "--only", mode],
                check=True,
            )
