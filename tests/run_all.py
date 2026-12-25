"""Run every test of the repository and name the ones that fail.

    python -B tests/run_all.py                 one at a time
    python -B tests/run_all.py --jobs 3        three at a time
    python -B tests/run_all.py usable b6       only tests whose name contains one of these

Each worker has its own copy of the repository, because the tests build into and write
beside the sources. The working tree, and an application running from it, are not touched.
Needs Docker, Chrome (B3_BROWSER) and the installed packages of platform/b3 and web/qr.
"""

import argparse
import ast
import os
import queue
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from threading import Lock, Thread

ROOT = Path(__file__).resolve().parents[1]
MODULES = ["platform/b3/node_modules", "platform/b3/web/qr/node_modules"]
LIMIT = 900
PYTHON = [sys.executable, "-B"]
NODE_TEST = ["node", "--test", "--test-reporter=spec"]


# These labs hold many separate trials, each with its own database, and are run one trial at a time:
# together they come close to the time limit of one test.
SPLIT = {"usable_lab", "input_lab"}


def trials(path):
    """The names in TRIALS of a lab, read without running it, so a new trial is not forgotten."""
    for node in ast.parse(path.read_text(encoding="utf8")).body:
        if isinstance(node, ast.Assign) and any(getattr(t, "id", "") == "TRIALS" for t in node.targets):
            return [ast.literal_eval(key) for key in node.value.keys]
    raise ValueError(f"No TRIALS in {path}")


def tests():
    """Name and the commands to run, found on disk so a new lab is not forgotten."""
    b7 = sorted(f"tests/b7/{p.name}" for p in (ROOT / "tests/b7").glob("*.test.mjs"))
    found = [
        ("unittest", [PYTHON + ["-m", "unittest", "discover", "-s", "tests"]]),
        ("check_examples", [PYTHON + ["docs/specs/check_examples.py"]]),
        ("H2", [PYTHON + ["docs/specs/B2_h2_review.py", "draft.2"]]),
        ("B7", [NODE_TEST + b7]),
        (
            "maintenance-rules",
            [
                ["node", "platform/b3/node_modules/typescript/bin/tsc", "-p", "platform/b3/tsconfig.json"],
                NODE_TEST + ["tests/b5/maintenance-rules.test.cjs"],
            ],
        ),
        ("b4/check_ui", [PYTHON + ["tests/b4/check_ui.py"]]),
        ("b3/run", [PYTHON + ["tests/b3/run.py"]]),
        ("b5/run", [PYTHON + ["tests/b5/run.py"]]),
        ("b5/catalog", [PYTHON + ["tests/b5/catalog.py"]]),
    ]
    for p in sorted((ROOT / "tests/b5").glob("*_lab.py")):
        lab = PYTHON + [f"tests/b5/{p.name}"]
        if p.stem in SPLIT:
            found += [(f"b5/{p.stem}-{name}", [lab + ["--only", name]]) for name in trials(p)]
        else:
            found.append((f"b5/{p.stem}", [lab]))
    for folder in ("b6", "b8"):
        found += [(f"{folder}/{p.name[:-9]}", [NODE_TEST + [f"tests/{folder}/{p.name}"]])
                  for p in sorted((ROOT / "tests" / folder).glob("*.test.mjs"))]
    return found


def link(source, target):
    if os.name == "nt":
        import _winapi

        _winapi.CreateJunction(str(source), str(target))
    else:
        os.symlink(source, target, target_is_directory=True)


def copy_tree(target):
    # A local clone brings the history that one lab reads old files from.
    subprocess.run(["git", "clone", "--quiet", "--no-hardlinks", "--no-checkout", str(ROOT), str(target)], check=True)
    listed = subprocess.run(
        ["git", "-C", str(ROOT), "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
        check=True, capture_output=True,
    ).stdout
    for name in filter(None, listed.decode("utf8").split("\0")):
        source = ROOT / name
        if not source.is_file():
            continue  # deleted in the working tree
        (target / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target / name)
    for name in MODULES:
        link(ROOT / name, target / name)


def remove_tree(folder):
    # The links go first, so nothing behind them can be removed.
    for name in MODULES:
        path = folder / name
        if os.path.lexists(path):
            os.rmdir(path) if os.name == "nt" else os.unlink(path)

    def writable(function, path, _):
        os.chmod(path, stat.S_IWRITE)
        function(path)

    if not folder.exists():
        return
    handler = "onexc" if sys.version_info >= (3, 12) else "onerror"
    for attempt in range(20):
        try:
            shutil.rmtree(folder, **{handler: writable})
            return
        except OSError:
            time.sleep(0.5)  # Windows releases files of an ended browser a little later
    print(f"Left behind: {folder}")


def remove_leftovers(folder):
    # A test ended by force cannot take down its own database. Only projects started from this copy.
    listed = subprocess.run(
        ["docker", "ps", "--all", "--format",
         '{{.Label "com.docker.compose.project"}}\t{{.Label "com.docker.compose.project.config_files"}}'],
        capture_output=True, encoding="utf8", errors="replace",
    )
    if listed.returncode:
        return
    for line in sorted(set(listed.stdout.splitlines())):
        project, _, files = line.partition("\t")
        if project.startswith("v2b3") and files and Path(files.split(",")[0]).is_relative_to(folder):
            subprocess.run(
                ["docker", "compose", "--project-name", project, "--file", files.split(",")[0],
                 "down", "--volumes", "--remove-orphans"],
                env={**os.environ, "B3_ENV": "test", "B3_DB_PASSWORD": "unused"}, capture_output=True,
            )


def run_command(command, folder, env, log):
    group = {} if os.name == "nt" else {"start_new_session": True}
    try:
        process = subprocess.Popen(command, cwd=folder, env=env, stdout=log, stderr=subprocess.STDOUT, **group)
    except OSError as error:
        log.write(f"Cannot run {command[0]}: {error}\n".encode())
        return -1
    try:
        return process.wait(LIMIT)
    except subprocess.TimeoutExpired:
        # Only the processes this test started.
        if os.name == "nt":
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(process.pid)], capture_output=True)
        else:
            os.killpg(process.pid, signal.SIGKILL)
        process.wait()
        log.write(f"\nStopped after {LIMIT} seconds.\n".encode())
        return -1


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--jobs", type=int, default=1, help="tests at the same time (1 to 4)")
    parser.add_argument("names", nargs="*", help="run only tests whose name contains one of these")
    args = parser.parse_args()
    selected = [t for t in tests() if not args.names or any(n in t[0] for n in args.names)]
    if not selected or not 1 <= args.jobs <= 4:
        parser.error("no test selected, or --jobs out of range")
    missing = [name for name in MODULES if not (ROOT / name).is_dir()]
    if missing:
        print("Missing packages. Run: npm ci --prefix platform/b3 and npm ci --prefix platform/b3/web/qr")
        return 1

    work = Path(os.path.realpath(tempfile.mkdtemp(prefix="v2-tests-")))
    logs = work / "logs"
    logs.mkdir()
    env = dict(os.environ)
    # A test that measures time holds its limits only when it has the machine to itself.
    env["V2_TEST_JOBS"] = str(min(args.jobs, len(selected)))
    if "B3_BROWSER" in env:
        env.setdefault("B4_BROWSER", env["B3_BROWSER"])
    pending = queue.Queue()
    for test in selected:
        pending.put(test)
    results, printing = {}, Lock()

    def worker(folder):
        while True:
            try:
                name, commands = pending.get_nowait()
            except queue.Empty:
                return
            path = logs / (name.replace("/", "-") + ".log")
            started = time.monotonic()
            with path.open("wb") as log:
                passed = all(run_command(command, folder, env, log) == 0 for command in commands)
            if not passed:
                remove_leftovers(folder)
            seconds = time.monotonic() - started
            with printing:
                results[name] = passed
                print(f"{'PASS' if passed else 'FAIL'}  {name}  ({seconds:.0f}s)", flush=True)
                if not passed:
                    tail = path.read_bytes().decode("utf8", errors="replace").splitlines()[-200:]
                    text = "\n".join("      " + line for line in tail)
                    encoding = sys.stdout.encoding or "utf-8"
                    print(text.encode(encoding, errors="replace").decode(encoding), flush=True)
                    if os.environ.get("GITHUB_ACTIONS") == "true":
                        # Shown on the result page, which can be read without opening the log.
                        short = "\n".join(tail)[-6000:]
                        for char, code in (("%", "%25"), ("\r", "%0D"), ("\n", "%0A")):
                            short = short.replace(char, code)
                        print(f"::error title=FAIL {name}::" + short.encode(encoding, errors="replace").decode(encoding), flush=True)

    folders = []
    started = time.monotonic()
    try:
        for number in range(min(args.jobs, len(selected))):
            folders.append(work / f"copy{number + 1}")
            copy_tree(folders[-1])
        print(f"{len(selected)} tests, {len(folders)} at a time. Logs: {logs}", flush=True)
        threads = [Thread(target=worker, args=(folder,), daemon=True) for folder in folders]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
    finally:
        for folder in folders:
            remove_tree(folder)

    failed = [name for name, _ in selected if not results.get(name)]
    print(f"\n{len(selected) - len(failed)} passed, {len(failed)} failed in {(time.monotonic() - started) / 60:.1f} minutes.")
    if failed:
        print("Failed: " + ", ".join(failed))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
