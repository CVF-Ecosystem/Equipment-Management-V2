"""Isolated catalog API and QR lab. Run from the repository root."""

import argparse
import json
import runpy
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
base = runpy.run_path(str(HERE / "run.py"))
b3 = base["b3"]
APP = base["APP"]
QR = APP / "web" / "qr"
DIST = APP / "web-dist"
PACKAGES = {
    "jsqr": (
        "1.4.0",
        "dxLob7q65Xg2DvstYkRpkYtmKm2sPJ9oFhrhmudT1dZvNFFTlroai3AWSpLey/w5vMcLBXRgOJsbXpdN9HzU/A==",
    ),
    "qrcode-generator": (
        "2.0.4",
        "mZSiP6RnbHl4xL2Ap5HfkjLnmxfKcPWpWe/c+5XxCuetEenqmNFf1FH/ftXPCtFG5/TDobjsjz6sSNL0Sr8Z9g==",
    ),
}


def build_qr():
    lock = json.loads((QR / "package-lock.json").read_text(encoding="utf8"))["packages"]
    assert len(lock) == 3
    for name, (version, digest) in PACKAGES.items():
        entry = lock["node_modules/" + name]
        assert entry["version"] == version and entry["integrity"] == "sha512-" + digest
        assert lock[""]["dependencies"][name] == version
        assert (
            json.loads(
                (QR / "node_modules" / name / "package.json").read_text(encoding="utf8")
            )["version"]
            == version
        )
    node = APP / "node_modules"
    if (QR / "tsconfig.json").exists():
        b3["run"](
            "node", node / "typescript/bin/tsc", "-p", QR / "tsconfig.json", "--noEmit"
        )
    b3["run"](
        "node",
        node / "vite/bin/vite.js",
        "build",
        QR,
        "--outDir",
        DIST / "qr",
        "--emptyOutDir",
    )
    assert (DIST / "qr/index.html").is_file()
    print("QR build OK", flush=True)


def browser(lab):
    probe = DIST / "qr-probe.js"
    script = (HERE / "qr_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as f:
        f.write("export function runQR(accounts){\n" + script + "\n}")
    try:
        lab.accounts["catalogJourney"] = "qr"
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        probe.unlink()


def serve(lab):
    if not sys.stdout.isatty():
        raise RuntimeError("Use an interactive terminal")
    print(f"http://127.0.0.1:{lab.port}/qr/index.html", flush=True)
    for name in ("A-M", "A-O", "B-M", "A-D"):
        print(name, lab.accounts[name], flush=True)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass


def trial(mode):
    lab = base["Trial"]("test")
    print("Run", b3["ID"], mode, flush=True)
    try:
        lab.setup()
        lab.sql((APP / "b5.sql").read_text(encoding="utf-8-sig"))
        if mode == "api":
            from catalog_api import verify

            labels = verify(lab)
            for log in lab.home.glob("*.log"):
                text = log.read_text(encoding="utf8")
                assert not any(code[3:] in text for code in labels), log.name
        else:
            lab.sql((APP / "catalog.sql").read_text(encoding="utf-8-sig"))
            lab.identity(fixture=False)
            if mode == "web":
                browser(lab)
            else:
                serve(lab)
        lab.sensitive_logs()
        print("Log check OK", flush=True)
    finally:
        lab.cleanup()


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--only", choices=["api", "web", "serve"])
    args = p.parse_args()
    if args.only:
        b3["build"]()
        if args.only != "api":
            build_qr()
        trial(args.only)
    else:
        import subprocess

        from check_preview import verify

        verify()
        for mode in ["api", "web"]:
            subprocess.run(
                [sys.executable, "-B", HERE / "catalog.py", "--only", mode], check=True
            )
