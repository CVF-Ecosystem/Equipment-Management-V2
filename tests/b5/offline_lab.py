"""B6-C3. Local operator drafts, encrypted queue and interrupted delivery."""

import argparse
import base64
import subprocess
import sys
import time

from catalog import APP, DIST, HERE, b3, base
from catalog_api import parallel
from flow_lab import seed
from import_lab import ImportLab, sql_source
from life_lab import T, assign

DAY = 86400000
WEB = APP / "web" / "offline"


class OfflineLab(ImportLab):
    def boot_import(self, seed=True, fixture=True):
        if seed:
            self.sql(sql_source("offline.sql"))
        super().boot_import(seed, fixture)


def verify(lab):
    a, op, second, tech, admin = map(
        lab.login, ["A-M", "A-NV01", "A-NV02", "A-NV03", "A-D"]
    )

    def key(who, status=200):
        return lab.v2("offline-key", who, {}, status)

    for who in [a, tech, admin]:
        key(who, 403)
    key(None, 401)
    lab.v2("offline-key", op, {"member": "A-NV02"}, 400)
    pair = parallel(lambda _: key(op))
    owner = pair[0]
    assert owner == pair[1] and len(base64.b64decode(owner["key"])) == 32
    other = key(second)
    assert owner["key"] != other["key"] and owner["owner"] != other["owner"]
    assert lab.sql("SELECT count(*) FROM offline_owner") == "2"
    print("D03 operator access, concurrent vault and account isolation OK", flush=True)
    png = b3["png"]()
    photo = lab.call("photos", op, png, "png", 201)
    spare = lab.call("photos", op, png, "spare", 201)
    lab.clock(T + 1000)
    body = {
        "description": "Báo hỏng mẫu",
        "equipmentId": "001",
        "attachmentIds": [photo["id"]],
    }
    result = lab.call("repairs", op, body, "report", 201)
    assign(lab, a, "A-NV02")
    lab.call("repairs", op, body, "report", 404)
    assign(lab, a, "A-NV01")
    lab.shutdown()
    lab.boot_import(seed=False)
    lab.clock(T + DAY - 1)
    key(op, 401)
    op = lab.login("A-NV01")
    assert key(op) == owner
    assert lab.call("photos", op, png, "png") == photo
    lab.clock(T + DAY)
    assert lab.call("photos", op, png, "png", 409)["code"] == "RETRY_EXPIRED"
    expired = {**body, "attachmentIds": [spare["id"]]}
    assert lab.call("repairs", op, expired, "late", 409)["code"] == "PHOTO_UNAVAILABLE"
    lab.clock(T + DAY + 999)
    assert lab.call("repairs", op, body, "report") == result
    lab.clock(T + DAY + 1000)
    assert lab.call("repairs", op, body, "report", 409)["code"] == "RETRY_EXPIRED"
    assert lab.sql("SELECT count(*) FROM repair") == "1"
    assert lab.sql("SELECT count(*) FROM photo WHERE repair_id IS NULL") == "1"
    for file in lab.home.glob("*.log"):
        assert owner["key"] not in file.read_text(encoding="utf8")
    print(
        "D04 permission loss, restart, independent 24h boundaries and retention OK",
        flush=True,
    )


def build_offline():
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
        DIST / "offline",
        "--emptyOutDir",
    )


def browser(lab):
    probe = DIST / "offline-probe.js"
    script = (HERE / "offline_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as f:
        f.write("export function runOffline(accounts){\n" + script + "\n}")
    try:
        lab.accounts["catalogJourney"] = "offline"
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        probe.unlink()


def serve(lab):
    if not sys.stdout.isatty():
        raise RuntimeError("Use an interactive terminal")
    print(f"http://127.0.0.1:{lab.port}/offline/index.html", flush=True)
    for name in ("A-NV01", "A-NV02"):
        print(name, lab.accounts[name], flush=True)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass


def trial(mode):
    lab = OfflineLab()
    print("Run", b3["ID"], mode, flush=True)
    try:
        seed(lab, fixture=True)
        if mode == "api":
            verify(lab)
        elif mode == "web":
            browser(lab)
            base["wait"](
                lambda: lab.sql("SELECT count(*) FROM jobs WHERE result='MATCH'") == "1"
            )
            assert lab.counts() == "1|1|2|1|1", lab.counts()
            assert (
                lab.sql("SELECT count(*) FROM photo WHERE repair_id IS NOT NULL") == "1"
            )
            assert (
                lab.sql(
                    "SELECT count(*) FROM repair WHERE reporter='A-NV01' AND equipment='001'"
                )
                == "1"
            )
            print(
                "D01-D04 Chrome one linked photo, one report and one event OK",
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
            build_offline()
        trial(args.only)
    else:
        for mode in ("api", "web"):
            subprocess.run(
                [sys.executable, "-B", HERE / "offline_lab.py", "--only", mode],
                check=True,
            )
