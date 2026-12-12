"""G09-G12: competing sessions, then reassignment across Chrome restarts."""

import hashlib
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

from catalog import DIST, HERE, b3, base
from flow_lab import build_flow, seed
from life_lab import assign, ms
from queue_lab import QueueLab


def exercise(lab, root):
    def visit(profile, step, *names):
        home = root / profile
        home.mkdir(exist_ok=True)
        accounts = {name: lab.accounts[name] for name in names}
        accounts.update(catalogJourney="conflict", step=step, target=rid, user=names[0])
        print(profile, step, flush=True)
        base["browser"](SimpleNamespace(home=home, port=lab.port,
                                        accounts=accounts, counts=lab.counts))

    start = ms("2026-12-31T16:40:00Z")
    end = start + 45 * 60000
    lab.clock(start)
    op = lab.login("A-NV01")
    png = b3["png"]()
    pid = lab.call("photos", op, png, "sample", 201)["id"]
    rid = lab.call("repairs", op, {
        "equipmentId": "001", "description": "G09 Đèn cảnh báo",
        "attachmentIds": [pid],
    }, "open", 201)["id"]
    visit("office", "assign", "A-M")
    tech = lab.sql("SELECT assignee FROM repair WHERE state='ASSIGNED' AND version=2")
    assert tech in ("A-NV03", "A-NV04")
    assert lab.counts() == "1|2|3|1|1"
    lab.clock(end)
    visit("field", "close", tech)
    visit("office", "history", "A-M")
    expected = "1|3|4|1|1"
    assert lab.counts() == expected
    manager = lab.login("A-M")
    (row,) = lab.v2("workshop", manager)["items"]
    assert row["id"] == rid and row["state"] == "CLOSED" and row["assignee"] == tech
    assert row["openedMs"] == start and row["closedMs"] == end
    assert row["work"] in ("G10 Thay đèn", "G10 Sửa dây")
    assert [(e["action"], e["actor"], e["version"]) for e in row["events"]] == [
        ("REPORT", "A-NV01", 1), ("ASSIGN", "A-M", 2), ("CLOSE", tech, 3)
    ]
    assert lab.call("reports/summary", manager) == {"open": 0, "closed": 1}
    assert not lab.v2("workshop", lab.login("B-M"))["items"]
    assert lab.sql("SELECT count(*) FROM jobs WHERE result='MATCH'") == "1"
    digest = hashlib.sha256(png).hexdigest()
    assert lab.sql("SELECT id,digest,repair_id FROM photo") == f"{pid}|{digest}|{rid}"
    assert (lab.files / (pid + ".png")).read_bytes() == png

    visit("field", "save", "A-NV01")
    assign(lab, manager, "A-NV02")
    visit("field", "resolve", "A-NV02", "A-NV01")
    visit("office", "private", "A-NV01")
    visit("field", "archive", "A-NV02", "A-NV01")
    assert lab.counts() == expected
    assert list(lab.files.glob("*.png")) == [lab.files / (pid + ".png")]
    print("G09-G12", tech, row["work"], "45 min, isolated resolution OK", flush=True)


def trial():
    lab = QueueLab()
    print("Run", b3["ID"], flush=True)
    try:
        seed(lab, fixture=True)
        probe = DIST / "conflict-probe.js"
        script = (HERE / "conflict_journey.js").read_text(encoding="utf-8-sig")
        with probe.open("x", encoding="utf8") as out:
            out.write("export function runConflict(accounts){\n" + script + "\n}")
        try:
            with TemporaryDirectory(dir=lab.home, prefix="profiles-") as profiles:
                exercise(lab, Path(profiles))
        finally:
            probe.unlink()
        lab.sensitive_logs()
    finally:
        lab.cleanup()


if __name__ == "__main__":
    b3["build"]()
    build_flow()
    trial()
