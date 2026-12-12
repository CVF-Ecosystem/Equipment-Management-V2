"""G01-G04: restart two independent Chrome profiles against one local lab."""

from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

from catalog import DIST, HERE, b3, base
from flow_lab import build_flow, evidence, seed
from queue_lab import QueueLab


def exercise(lab, root):
    field, office = root / "field", root / "office"
    field.mkdir()
    office.mkdir()

    def visit(profile, step, *names):
        # Each invocation starts and closes Chrome. Only the profile persists.
        accounts = {name: lab.accounts[name] for name in names}
        accounts.update(
            catalogJourney="device",
            step=step,
            viewport="390" if profile == field else "1200",
        )
        print(profile.name, step, flush=True)
        base["browser"](
            SimpleNamespace(
                home=profile, port=lab.port, accounts=accounts, counts=lab.counts
            )
        )

    visit(field, "draft", "A-NV01")
    visit(office, "isolated", "A-NV01")
    assert lab.counts() == "0|0|0|0|0"
    visit(field, "retry", "A-NV01", "A-NV02")
    assert lab.counts() == "1|1|2|1|1"
    visit(office, "assign", "A-M")
    assert lab.counts() == "1|2|3|1|1"
    visit(field, "finish", "A-NV03")
    visit(office, "history", "A-M")
    visit(field, "remaining", "A-NV01")
    evidence(lab, 1)
    assert (
        lab.sql("""SELECT count(*) FROM repair_note n JOIN repair r
           ON (r.site,r.id)=(n.site,n.repair_id)
           WHERE r.description='G02 Đèn báo' AND r.site='A' AND n.actor='A-NV03'""")
        == "1"
    )
    assert lab.sql("SELECT count(*) FROM repair_note") == "1"
    assert lab.call("reports/summary", lab.login("A-M")) == {"open": 0, "closed": 1}


def trial():
    lab = QueueLab()
    print("Run", b3["ID"], flush=True)
    try:
        seed(lab, fixture=True)
        script = (HERE / "device_journey.js").read_text(encoding="utf-8-sig")
        probe = DIST / "device-probe.js"
        with probe.open("x", encoding="utf8") as out:
            out.write("export function runDevice(accounts){\n" + script + "\n}")
        try:
            with TemporaryDirectory(dir=lab.home, prefix="profiles-") as profiles:
                exercise(lab, Path(profiles))
        finally:
            probe.unlink()
        lab.sensitive_logs()
        print(
            "G01-G04 two local profiles, one closed repair and one note OK", flush=True
        )
    finally:
        lab.cleanup()


if __name__ == "__main__":
    b3["build"]()
    build_flow()
    trial()
