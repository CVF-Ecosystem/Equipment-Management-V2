"""D13-D16. Real manager reassignments across interrupted draft submissions."""

from catalog import DIST, HERE, b3, base
from flow_lab import build_flow, seed
from queue_lab import QueueLab


def trial():
    lab = QueueLab()
    print("Run", b3["ID"], flush=True)
    try:
        seed(lab, fixture=True)
        probe = DIST / "reconnect-probe.js"
        script = (HERE / "reconnect_journey.js").read_text(encoding="utf-8-sig")
        with probe.open("x", encoding="utf8") as out:
            out.write("export function runReconnect(accounts){\n" + script + "\n}")
        try:
            lab.accounts["catalogJourney"] = "reconnect"
            base["browser"](lab)
        finally:
            lab.accounts.pop("catalogJourney", None)
            probe.unlink()
        base["wait"](
            lambda: lab.sql("SELECT count(*) FROM jobs WHERE result='MATCH'") == "1"
        )
        assert lab.counts() == "1|1|4|3|1", lab.counts()
        assert (
            lab.sql("""SELECT count(*) FROM repair r
          JOIN event e ON (e.site,e.repair_id)=(r.site,r.id)
          JOIN photo p ON (p.site,p.repair_id)=(r.site,r.id)
          WHERE r.site='A' AND r.equipment='001' AND r.reporter='A-NV01'
          AND r.description='D15' AND p.owner=r.reporter
          AND e.action='REPORT' AND e.version=1 AND e.actor=r.reporter""")
            == "1"
        )
        assert (
            lab.sql("""SELECT count(*) FROM photo WHERE site='A'
          AND owner='A-NV01' AND repair_id IS NULL""")
            == "2"
        )
        lab.sensitive_logs()
        print(
            "D13-D16 one report, two unattached photos, owner and logs OK", flush=True
        )
    finally:
        lab.cleanup()


if __name__ == "__main__":
    b3["build"]()
    build_flow()
    trial()
