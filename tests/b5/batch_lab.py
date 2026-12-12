"""J15–J18. Synthetic local templates, batch preview and two independent sessions."""

import argparse
import hashlib
import json
import subprocess
import sys
import time

from catalog import APP, DIST, HERE, b3, base
from catalog_api import parallel
from cycle_lab import CREATE, CycleLab, build_cycle, command
from flow_lab import seed
from import_lab import ImportLab, sql_source
from life_lab import T
from plan_lab import DAY

WEB = APP / "web" / "batch"
WHY = "Lịch mẫu tháng 12"
SAVE = {
    "action": "SAVE",
    "group": "N01",
    "system": "Động cơ",
    "kind": "SERVICE",
    "job": "Kiểm tra",
    "months": 1,
    "hours": 100,
    "revision": 0,
    "reason": WHY,
}
FIRST = {
    "code": "001",
    "completed": "2026-11-02",
    "completedMeter": 20,
    "currentMeter": 80,
}
SECOND = {**FIRST, "code": "XN-02", "completed": "2026-11-30", "currentMeter": 120}
ROWS = [FIRST, SECOND]


class BatchLab(CycleLab):
    def boot_import(self, seed=True, fixture=True):
        if seed:
            for schema in ("journal.sql", "plan.sql", "cycle.sql", "batch.sql"):
                self.sql(sql_source(schema))
        ImportLab.boot_import(self, seed, fixture)

    def batch(self, user, body, key=None, status=201):
        return self.post(user, body, key, status, path="/v2/batch")

    def preview(self, user, template, rows=ROWS, status=200):
        body = {
            "action": "PREVIEW",
            "templateId": template["id"],
            "revision": template["revision"],
            "reason": WHY,
            "rows": rows,
        }
        return self.batch(user, body, status=status)

    def confirmable(self, user, template, rows=ROWS):
        preview = self.preview(user, template, rows)
        assert preview["previewId"] and all(
            r["error"] is None for r in preview["rows"]
        ), preview
        return {
            "action": "CONFIRM",
            "templateId": template["id"],
            "revision": template["revision"],
            "reason": WHY,
            "rows": rows,
            "previewId": preview["previewId"],
        }


def verify(lab):
    a, a2, b, tech, op, admin = map(
        lab.login, ["A-M", "A-M", "B-M", "A-NV03", "A-NV01", "A-D"]
    )
    send = lab.batch
    for who, status in [(None, 401), (tech, 403), (op, 403), (admin, 403)]:
        lab.v2("batch", who, status=status)
        send(who, SAVE, "no", status)
    assert lab.v2("batch", a)["today"] == "2026-12-02"
    for patch in (
        {"site": "B"},
        {"reason": " "},
        {"revision": -1},
        {"hours": 0},
        {"months": None, "hours": None},
        {"kind": "other"},
    ):
        send(a, {**SAVE, **patch}, "bad", 400)
    send(a, SAVE, None, 400)
    send(a, {**SAVE, "group": "ABSENT"}, "unknown", (400, 404))
    template = send(a, SAVE, "new")
    assert send(a, SAVE, "new", 200) == template
    send(a, {**SAVE, "system": "  động   CƠ ", "job": "Khác"}, "again", 409)
    assert not lab.v2("batch", b)["templates"]
    lab.preview(b, template, status=404)
    assert send(b, SAVE, "new")["id"] != template["id"]
    pending = lab.confirmable(a, template)
    updated = {**SAVE, "revision": 1, "hours": 120}
    new = send(a2, updated, "update")
    assert new["id"] == template["id"] and new["revision"] == 2
    send(a, updated, "old", 409)
    send(a, pending, "changed", 409)
    assert not lab.v2("cycle", a)["items"]
    print(
        "J15 roles, site isolation, normalized template, changed revision rejected OK",
        flush=True,
    )

    lab.sql("INSERT INTO catalog_group VALUES ('A','NHÓM 2','Khác')")
    different = send(a, {**SAVE, "group": "NHÓM 2"}, "different")
    wrong = lab.preview(a, different, [FIRST])
    assert wrong["previewId"] is None and wrong["rows"][0]["error"] == "WRONG_GROUP"
    for rows in ([], [FIRST] * 51):
        lab.preview(a, new, rows, 400)
    full = lab.preview(a, new, [FIRST] * 50)
    assert full["previewId"] is None and len(full["rows"]) == 50
    errors = lab.preview(
        a,
        new,
        [
            FIRST,
            SECOND,
            {**SECOND, "code": "\u0085 xn-02 \u001c"},
            {**FIRST, "code": "missing"},
        ],
    )
    assert errors["previewId"] is None
    assert [r["line"] for r in errors["rows"]] == [1, 2, 3, 4]
    assert (
        errors["rows"][0]["error"] is None and errors["rows"][2]["error"] == "DUPLICATE"
    )
    assert errors["rows"][3]["error"] == "UNAVAILABLE"
    for patch in [
        {"completed": "2026-11-31"},
        {"completed": "2026-12-03"},
        {"currentMeter": -1},
        {"completedMeter": 1.001},
    ]:
        invalid = lab.preview(a, new, [{**FIRST, **patch}])
        assert invalid["previewId"] is None and invalid["rows"][0]["error"] == "INVALID"
    one, two = lab.preview(a, new)["rows"]
    assert one["code"] == "001" and one["due"]["byDate"] and one["due"]["meter"] == 140
    assert two["due"]["date"] == "2026-12-30" and not two["due"]["byHours"]
    assert not lab.v2("cycle", a)["items"]
    print(
        "J16 row diagnostics, group, 1/50/51 limits and no schedule on preview OK",
        flush=True,
    )

    # Change group after preview and preserve display spelling on the second vehicle.
    drift = lab.confirmable(a, new)
    lab.sql(
        "UPDATE catalog_equipment SET group_code='NHÓM 2' WHERE site='A' AND equipment='XN-02'"
    )
    send(a, drift, "changed-group", 409)
    lab.sql(
        "UPDATE catalog_equipment SET group_code='N01' WHERE site='A' AND equipment='XN-02'"
    )
    lab.sql("UPDATE equipment SET code=' xn-02 ' WHERE site='A' AND id='XN-02'")
    left, right = [lab.confirmable(user, new) for user in (a, a2)]
    send(a2, left, "wrong-session", (403, 404, 409))
    send(a, {**left, "reason": "Khác"}, "mismatch", 409)
    send(a, {**left, "rows": [SECOND, FIRST]}, "reordered", 409)
    assert not lab.v2("cycle", a)["items"]
    outcomes = parallel(
        lambda i: send([a, a2][i], [left, right][i], "race" + str(i), (201, 409))
    )
    (winner,) = [i for i, row in enumerate(outcomes) if "ids" in row]
    accepted = outcomes[winner]
    key = "race" + str(winner)
    body = [left, right][winner]
    user = [a, a2][winner]
    assert send(user, body, key, 200) == accepted
    assert (
        send(user, json.loads(json.dumps(body, sort_keys=True)), key, 200) == accepted
    )
    send(user, body, "repeat", 409)
    send(user, {**body, "reason": "Khác"}, key, 409)
    assert len(set(accepted["ids"])) == 2
    saved = [lab.item(a, cid) for cid in accepted["ids"]]
    assert [item["equipment"] for item in saved] == ["001", "XN-02"]
    assert [item["due"] for item in saved] == [one["due"], two["due"]]
    for line, item in enumerate(saved, 1):
        (event,) = item["history"]
        assert (
            event["action"] == "CREATE"
            and event["actor"] == "A-M"
            and event["reason"] == WHY
        )
        assert event["data"]["source"] == {
            "templateId": new["id"],
            "revision": 2,
            "line": line,
        }
    send(a, {**SAVE, "revision": 2, "hours": 135}, "later")
    assert [lab.item(a, cid) for cid in accepted["ids"]] == saved
    (old,) = [x for x in lab.v2("batch", a)["templates"] if x["id"] == new["id"]]
    assert [event["hours"] for event in old["history"]] == [100, 120, 135]
    assert not lab.v2("cycle", b)["items"]
    print(
        "J17 two sessions, stale and changed previews blocked, one commit, old schedules unchanged OK",
        flush=True,
    )

    # Manual entry on the second row after preview must roll the first row back.
    over = send(a, {**SAVE, "kind": "OVERHAUL"}, "overhaul")
    stale = lab.confirmable(a, over, [SECOND, FIRST])
    manual = lab.cycle(a, {**CREATE, "kind": "OVERHAUL"}, "manual")
    # Preserve b1e73bd's normalized field order for in-flight 24-hour retries.
    legacy = {**CREATE, "system": "ĐỘNG CƠ", "kind": "OVERHAUL"}
    order = (
        "action",
        "equipment",
        "system",
        "kind",
        "job",
        "completed",
        "completedMeter",
        "currentMeter",
        "reason",
        "months",
        "hours",
    )
    payload = json.dumps(
        {k: legacy[k] for k in order}, ensure_ascii=False, separators=(",", ":")
    )
    assert (
        lab.sql(
            "SELECT fingerprint FROM maintenance_cycle_request WHERE site='A' AND actor='A-M' AND request_key='manual'"
        )
        == hashlib.sha256(payload.encode()).hexdigest()
    )
    assert lab.cycle(a, legacy, "manual", 200) == manual
    send(a, stale, "late", 409)
    assert len(lab.v2("cycle", a)["items"]) == 3
    existing = lab.preview(a, over)
    assert existing["previewId"] is None and existing["rows"][0]["error"] == "EXISTS"
    ticket = lab.assigned(a, "planned")
    lab.cycle(a, command(manual["id"], 1, "LINK", repairId=ticket), "link")
    conflict = lab.preview(a, over)
    assert (
        conflict["previewId"] is None and conflict["rows"][0]["error"] == "OPEN_REPAIR"
    )
    assert conflict["rows"][1]["error"] is None
    # Losing the old session must not enable a fresh confirm after login.
    revoked = lab.confirmable(a, over, [SECOND])
    lab.v2("logout", a, {})
    send(a, revoked, "logged-out", 401)
    send(a2, revoked, "foreign-session", 409)
    lab.shutdown()
    lab.boot_import(seed=False)
    a = lab.login("A-M")
    assert [lab.item(a, cid) for cid in accepted["ids"]] == saved
    assert send(a, body, key, 200) == accepted
    lab.clock(T + DAY - 1)
    a = lab.login("A-M")
    assert send(a, body, key, 200) == accepted
    assert send(a, SAVE, "new", 200) == template
    lab.clock(T + DAY)
    send(a, body, key, 409)
    send(a, SAVE, "new", 409)
    assert lab.sql("SELECT count(*) FROM maintenance_cycle WHERE site='A'") == "3"
    assert (
        lab.sql(
            "SELECT count(*) FROM maintenance_cycle_event WHERE site='A' AND action='CREATE'"
        )
        == "3"
    )
    print("J18 existing, linked, restart, logout and replay -1/0 ms OK", flush=True)


def build_batch():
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
        DIST / "batch",
        "--emptyOutDir",
    )


def browser(lab):
    probe = DIST / "batch-probe.js"
    script = (HERE / "batch_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as f:
        f.write("export function runBatch(accounts){\n" + script + "\n}")
    try:
        lab.accounts["catalogJourney"] = "batch"
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        probe.unlink()


def serve(lab):
    if not sys.stdout.isatty():
        raise RuntimeError("Use an interactive terminal")
    for page in ("batch", "cycle"):
        print(f"http://127.0.0.1:{lab.port}/{page}/index.html", flush=True)
    print("A-M", lab.accounts["A-M"], flush=True)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass


def trial(mode):
    lab = BatchLab()
    print("Run", b3["ID"], mode, flush=True)
    try:
        seed(lab, fixture=True)
        if mode == "api":
            verify(lab)
        elif mode == "web":
            browser(lab)
            a = lab.login("A-M")
            items = lab.v2("cycle", a)["items"]
            assert len(items) == 2 and {i["equipment"] for i in items} == {
                "001",
                "XN-02",
            }
            (template,) = lab.v2("batch", a)["templates"]
            assert template["revision"] == 2 and len(template["history"]) == 2
            for item in items:
                (event,) = item["history"]
                assert event["data"]["source"]["revision"] == 1
                assert item["hours"] == template["history"][0]["hours"]
            print(
                "J18 Chrome one batch, two original cycles, template changed OK",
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
            build_batch()
        if args.only == "serve":
            build_cycle()
        trial(args.only)
    else:
        for mode in ("api", "web"):
            subprocess.run(
                [sys.executable, "-B", HERE / "batch_lab.py", "--only", mode],
                check=True,
            )
