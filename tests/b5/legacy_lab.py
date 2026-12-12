"""D21-D24. Open real pre-step V2 drafts in the current operator queue."""

from pathlib import Path
from tempfile import TemporaryDirectory

from catalog import APP, DIST, HERE, b3, base
from flow_lab import build_flow, seed
from queue_lab import QueueLab

REV = "ca23255253e170d38728dc21fff0d74f9db42840"
TREE = "01cdd22d0a4ebc328b0eb085c131b4d36971ce20"
WRITER = f"{REV}:platform/b3/web/offline"


def git(*args):
    return b3["run"]("git", "--no-lazy-fetch", *args)


def build_writer(output):
    if git("rev-parse", WRITER).decode().strip() != TREE:
        raise RuntimeError("Unexpected legacy writer tree")
    # Keep the old relative CSS imports and the project's installed dependencies.
    with TemporaryDirectory(dir=APP / "web", prefix="legacy-") as work:
        for name in (
            "index.html",
            "main.tsx",
            "OperatorQueue.tsx",
            "store.ts",
            "queue.css",
            "offline.css",
            "vite.config.mjs",
        ):
            (Path(work) / name).write_bytes(git("show", f"{WRITER}/{name}"))
        b3["run"](
            "node",
            APP / "node_modules/vite/bin/vite.js",
            "build",
            work,
            "--base",
            f"/{output.name}/",
            "--outDir",
            output,
        )
    print("Legacy writer", TREE, flush=True)


def browser(lab, output):
    probe = DIST / "legacy-probe.js"
    script = (HERE / "legacy_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as out:
        out.write("export function runLegacy(accounts){\n" + script + "\n}")
    try:
        lab.accounts.update(catalogJourney="legacy", writer=output.name)
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        lab.accounts.pop("writer", None)
        probe.unlink()


def trial():
    lab = QueueLab()
    print("Run", b3["ID"], flush=True)
    try:
        with TemporaryDirectory(dir=DIST, prefix="legacy-") as output:
            build_writer(Path(output))
            seed(lab, fixture=True)
            browser(lab, Path(output))
        base["wait"](
            lambda: lab.sql("SELECT count(*) FROM jobs WHERE result='MATCH'") == "4"
        )
        assert lab.counts() == "4|4|8|4|4", lab.counts()
        assert (
            lab.sql("""SELECT string_agg(r.description,',' ORDER BY r.description)
          FROM repair r JOIN event e ON (e.site,e.repair_id)=(r.site,r.id)
          JOIN photo p ON (p.site,p.repair_id)=(r.site,r.id)
          WHERE r.site='A' AND r.equipment='001' AND r.reporter='A-NV01'
          AND e.actor=r.reporter AND e.action='REPORT' AND e.version=1
          AND p.owner=r.reporter""")
            == "D21-A,D21-B,D21-C,D21-D"
        )
        lab.sensitive_logs()
        print(
            "D21-D24 four unique reports, attachments, actors and logs OK", flush=True
        )
    finally:
        lab.cleanup()


if __name__ == "__main__":
    b3["build"]()
    build_flow()
    trial()
