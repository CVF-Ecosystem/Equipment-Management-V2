"""D17-D20. Reconcile local drafts without sending them."""

from catalog import DIST, HERE, b3, base
from flow_lab import build_flow, seed
from queue_lab import QueueLab


def trial():
    lab = QueueLab()
    print("Run", b3["ID"], flush=True)
    try:
        seed(lab, fixture=True)
        probe = DIST / "resolution-probe.js"
        script = (HERE / "resolution_journey.js").read_text(encoding="utf-8-sig")
        with probe.open("x", encoding="utf8") as out:
            out.write("export function runResolution(accounts){\n" + script + "\n}")
        try:
            lab.accounts["catalogJourney"] = "resolution"
            base["browser"](lab)
        finally:
            lab.accounts.pop("catalogJourney", None)
            probe.unlink()
        assert lab.counts() == "0|0|0|0|0"
        assert lab.sql("SELECT count(*) FROM offline_owner") == "2"
        lab.sensitive_logs()
        print(
            "D17-D20 two local resolutions, no submissions, owner and logs OK",
            flush=True,
        )
    finally:
        lab.cleanup()


if __name__ == "__main__":
    b3["build"]()
    build_flow()
    trial()
