"""D05–D08: integrated operator, manager and technician workflow."""

import argparse
import sys
import time

from catalog import DIST, HERE, b3, base
from flow_lab import build_flow, evidence, seed
from import_lab import sql_source
from offline_lab import OfflineLab, build_offline


class QueueLab(OfflineLab):
    def boot_import(self, seed=True, fixture=True):
        if seed:
            self.sql(sql_source("journal.sql"))
        super().boot_import(seed, fixture)


def browser(lab):
    probe = DIST / "queue-probe.js"
    script = (HERE / "queue_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as f:
        f.write("export function runQueue(accounts){\n" + script + "\n}")
    try:
        lab.accounts["catalogJourney"] = "queue"
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        probe.unlink()
    evidence(lab, 1)
    assert (
        lab.sql("SELECT count(*) FROM repair_note WHERE actor='A-NV03' AND site='A'")
        == "1"
    )
    assert lab.sql("SELECT count(*) FROM offline_owner WHERE site='A'") == "2"
    print("D05-D08 one repair, attachment, note, assignment and close OK", flush=True)


def serve(lab):
    if not sys.stdout.isatty():
        raise RuntimeError("Use an interactive terminal")
    for page in ("flow", "offline"):
        print(f"http://127.0.0.1:{lab.port}/{page}/index.html", flush=True)
    for name in ("A-NV01", "A-NV02", "A-M", "A-NV03"):
        print(name, lab.accounts[name], flush=True)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass


def trial(mode):
    lab = QueueLab()
    print("Run", b3["ID"], mode, flush=True)
    try:
        seed(lab, fixture=True)
        if mode == "web":
            browser(lab)
        else:
            serve(lab)
        lab.sensitive_logs()
        print("Log check OK", flush=True)
    finally:
        lab.cleanup()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=["web", "serve"], default="web")
    args = parser.parse_args()
    b3["build"]()
    build_flow()
    build_offline()
    trial(args.only)
