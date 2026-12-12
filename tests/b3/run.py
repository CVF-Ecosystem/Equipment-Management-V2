"""Run from V2 root: python -B tests/b3/run.py [--serve]. Local synthetic only."""

import argparse
import hashlib
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from http.client import HTTPConnection
from pathlib import Path
from threading import Barrier

if not __debug__:
    raise RuntimeError("Assertions required")
ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "platform/b3"
NODE = "node"
CHROME = Path(
    os.environ.get(
        "B3_BROWSER", r"C:\Program Files\Google\Chrome\Application\chrome.exe"
    )
)
DAY = 86400000
T0 = 1797037200000
ID = secrets.token_hex(6)
RUN = APP / ".runtime" / ID
sys.path[:0] = [str(ROOT / "tests"), str(ROOT)]
from jsonschema import Draft202012Validator
from test_photos import png

SPEC = json.loads((ROOT / "docs/specs/B2_OPENAPI.json").read_text(encoding="utf8"))


def run(*args, env=None, data=None, timeout=100):
    result = subprocess.run(
        args, env=env, input=data, check=False, capture_output=True, timeout=timeout
    )
    if result.returncode:
        raise RuntimeError(
            str(args[:3])
            + " "
            + (result.stderr or result.stdout).decode(errors="replace")[-800:]
        )
    return result.stdout


def eventually(check, timeout=12):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        try:
            if check():
                return
        except OSError:
            pass
        time.sleep(0.15)
    raise AssertionError(f"Timeout: {check}")


def build():
    lock = APP / "package-lock.json"
    inv = json.loads(
        (ROOT / "docs/reviews/B3/NPM_INVENTORY.json").read_text(encoding="utf8")
    )
    assert (
        hashlib.sha256(lock.read_bytes().replace(b"\r\n", b"\n")).hexdigest()
        == inv["lockSha256"]
    )
    for cfg in ("tsconfig.json", "tsconfig.web.json"):
        run(NODE, APP / "node_modules/typescript/bin/tsc", "-p", APP / cfg)
    run(
        NODE,
        APP / "node_modules/vite/bin/vite.js",
        "build",
        APP / "web",
        "--outDir",
        APP / "web-dist",
        "--emptyOutDir",
    )
    print("Build OK", run(NODE, "-v").decode().strip(), inv["lockSha256"], flush=True)


class Lab:
    def __init__(self, name):
        assert name in ("test", "restore")
        self.name = name
        self.home = RUN / name
        self.files = self.home / "files"
        self.files.mkdir(parents=True)
        self.project = f"v2b3{ID}{name}"
        self.db = "b3_" + name
        self.processes = {}
        self.created = False
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.port = s.getsockname()[1]
        self.cfg = {
            "B3_ENV": name,
            "B3_FILES": str(self.files),
            "B3_PORT": str(self.port),
            "B3_SESSION_MODE": "synthetic",
        }
        self.password = secrets.token_hex(32)
        self.clock(T0)

    def clock(self, ms):
        (self.home / "clock").write_text(str(ms), encoding="ascii")

    def env(self):
        # Do not inherit a custom database target or application configuration.
        env = {
            k: v
            for k, v in os.environ.items()
            if not k.startswith(("B3_", "PG", "COMPOSE_"))
        }
        return {**env, **self.cfg, "B3_DB_PASSWORD": self.password}

    def compose(self, *args, data=None):
        return run(
            "docker",
            "compose",
            "--project-name",
            self.project,
            "--file",
            APP / "compose.yaml",
            *args,
            env=self.env(),
            data=data,
        )

    def sql(self, statement):
        return (
            self.compose(
                "exec",
                "-T",
                "db",
                "psql",
                "-X",
                "-qAt",
                "-v",
                "ON_ERROR_STOP=1",
                "-U",
                "b3",
                "-d",
                self.db,
                data=statement.encode(),
            )
            .decode()
            .strip()
        )

    def setup(self, dump=None):
        local = (
            run(
                "docker", "context", "inspect", "--format", "{{.Endpoints.docker.Host}}"
            )
            .decode()
            .strip()
        )
        if not local.startswith(("npipe://", "unix://")) or os.getenv("DOCKER_HOST"):
            raise RuntimeError("Require local Docker context")
        self.created = True
        self.compose("up", "-d", "--wait", "--wait-timeout", "55")
        addr = self.compose("port", "db", "5432").decode().strip()
        assert re.fullmatch(r"127\.0\.0\.1:\d+", addr), addr
        self.cfg["B3_DB_PORT"] = addr.split(":")[1]
        if dump is None:
            self.sql(
                "BEGIN;\n"
                + "\n".join(
                    (APP / f).read_text(encoding="utf-8-sig")
                    for f in ("schema.sql", "worker.sql")
                )
                + "\nCOMMIT;"
            )
        else:
            self.compose(
                "exec",
                "-T",
                "db",
                "pg_restore",
                "-e",
                "--single-transaction",
                "-U",
                "b3",
                "-d",
                self.db,
                data=dump,
            )
        print(self.name, self.sql("show server_version"), addr, flush=True)

    def start(self, kind, **options):
        assert kind not in self.processes
        with (self.home / (kind + ".log")).open("ab") as out:
            self.processes[kind] = subprocess.Popen(
                [NODE, APP / "dist/main.js", kind],
                env=self.env() | options,
                stdout=out,
                stderr=out,
            )

    def stop(self, kind):
        proc = self.processes.pop(kind, None)
        if proc:
            if proc.poll() is None:
                proc.terminate()
            proc.wait(10)

    def shutdown(self):
        for k in ("api", "worker"):
            self.stop(k)

    def cleanup(self):
        self.shutdown()
        if self.created:
            self.compose("down", "--volumes", "--timeout", "5")
            self.created = False

    def health(self, path="ready"):
        with closing(HTTPConnection("127.0.0.1", self.port, timeout=3)) as c:
            c.request("GET", "/health/" + path)
            return c.getresponse().status

    def boot(self):
        self.start("worker")
        self.start("api")
        eventually(lambda: self.health() == 200)
        assert self.health("live") == 200

    def call(self, path, actor="A-M", body=None, key=None, status=200, trace=None):
        headers = {"Authorization": "Bearer " + actor}
        method = "GET" if body is None else "POST"
        if key:
            headers["Idempotency-Key"] = key
        if isinstance(body, bytes):
            headers["Content-Type"] = "multipart/form-data; boundary=boundary"
            body = (
                b'--boundary\r\nContent-Disposition: form-data; name="file"; filename="sample.png"\r\nContent-Type: image/png\r\n\r\n'
                + body
                + b"\r\n--boundary--\r\n"
            )
        elif body is not None:
            headers["Content-Type"] = "application/json"
            body = json.dumps(body).encode()
        with closing(HTTPConnection("127.0.0.1", self.port, timeout=8)) as c:
            c.request(method, "/v1/" + path, body, headers)
            response = c.getresponse()
            raw = response.read()
            assert response.status in (
                status if isinstance(status, tuple) else [status]
            ), (path, response.status, raw[:240])
            result = json.loads(raw)
            route = re.sub(
                r"^/(equipment|repairs)/[^/]+/", r"/\1/{id}/", "/" + path.split("?")[0]
            )
            schema = SPEC["paths"][route][method.lower()]["responses"][
                str(response.status)
            ]["content"]["application/json"]["schema"]
            Draft202012Validator({"components": SPEC["components"], **schema}).validate(
                result
            )
            request_id = response.getheader("X-Request-Id")
            assert request_id
            if trace is not None:
                trace.append(request_id)
            return result

    def counts(self):
        return self.sql(
            "select "
            + ",".join(
                f"(select count(*) from {table})"
                for table in ("repair", "event", "request_result", "photo", "jobs")
            )
        )

    def snapshot(self):
        tables = ("repair", "event", "request_result", "photo", "jobs")
        return {
            t: self.sql(
                f"select md5(coalesce(string_agg(row_to_json(r)::text,'' order by row_to_json(r)::text),'')) from {t} r"
            )
            for t in tables
        } | {
            "files": {
                f.name: hashlib.sha256(f.read_bytes()).hexdigest()
                for f in self.files.glob("*.png")
            }
        }

    def reject(self, missing=None, override=None, reason=None):
        env = self.env()
        if missing:
            del env[missing]
        p = subprocess.run(
            [NODE, APP / "dist/main.js", "api"],
            env=env | (override or {}),
            check=False,
            capture_output=True,
            timeout=6,
        )
        assert p.returncode != 0 and (reason or missing).encode() in p.stderr, (
            missing,
            p.stderr[:200],
        )
        print("Rejected", reason or missing, p.returncode, flush=True)


HISTORY = "equipment/X/repairs"
REPORT = {"equipmentId": "X", "description": "Demo"}


def browser(lab):
    web = APP / "web-dist"
    probe = web / "probe.html"
    js = Path(__file__).with_name("journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as out:
        out.write(f'<body><script type="module">{js}</script>')
    try:
        dom = run(
            CHROME,
            "--headless",
            "--disable-background-networking",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-sync",
            "--disable-extensions",
            "--disable-component-update",
            "--disable-gpu",
            "--no-proxy-server",
            f"--user-data-dir={lab.home}/profile",
            "--window-size=1366,950",
            "--virtual-time-budget=30000",
            "--dump-dom",
            f"http://127.0.0.1:{lab.port}/probe.html",
            timeout=45,
        )
        (lab.home / "dom.html").write_bytes(dom)
        assert b'data-verdict="PASS"' in dom, dom.split(b"<body")[-1][:400]
    finally:
        probe.unlink()


def config(lab):
    lab.shutdown()
    before = lab.snapshot()
    for name in [*lab.cfg, "B3_DB_PASSWORD"]:
        lab.reject(missing=name)
    lab.reject(override={"B3_ENV": "restore"}, reason="B3_FILES")
    assert lab.snapshot() == before
    lab.boot()
    print("P02 OK", flush=True)


def web(lab):
    browser(lab)
    for site in "AB":
        actor = site + "-M"
        assert lab.call("session", actor)["site"] == site
        assert lab.call("equipment", actor)["items"][0]["code"] == "XN-01"
        assert lab.call("reports/summary", actor) == {
            "open": 0,
            "closed": int(site == "A"),
        }
    assert lab.call(HISTORY, "B-M")["items"] == []
    (ticket,) = lab.call(HISTORY)["items"]
    assert ticket["version"] == 3 and ticket["state"] == "CLOSED"
    eventually(lambda: lab.sql("select count(*) from jobs where result='MATCH'") == "1")
    trace = lab.sql(
        "select e.request_id from event e join jobs j on e.site=j.site and e.request_id=j.request_id where e.action='REPORT'"
    )
    assert trace and all(
        trace in (lab.home / f"{name}.log").read_text() for name in ["api", "worker"]
    )
    print("P03 OK", trace, lab.counts(), flush=True)


def race(lab):
    call = lab.call
    item = call("repairs", "A-O", REPORT, "race", 201)
    assert item == call("repairs", "A-O", REPORT, "race")
    assert (
        call("repairs", "A-O", REPORT | {"description": "Changed"}, "race", 409)["code"]
        == "KEY_REUSED"
    )
    path = "repairs/" + item["id"]
    assign = {"version": 1, "assignee": "A-T"}
    call(path + "/assign", "B-M", assign, "cross", 404)
    work = {"version": 1, "work": "Done"}
    for i in range(2):
        assert (
            call(path + "/close", "A-T", work, f"early{i}", 403)["code"] == "ASSIGNEE"
        )
    assert call(path + "/assign", "A-M", assign, "assign")["version"] == 2
    barrier = Barrier(2)

    def attempt(i):
        barrier.wait(5)
        return call(
            path + "/close", "A-T", work | {"version": 2}, f"close{i}", (200, 409)
        )

    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(attempt, range(2)))
    assert sorted(r.get("code", r.get("state")) for r in results) == [
        "CLOSED",
        "STALE",
    ], results
    assert (
        lab.sql(
            "select count(*) from event where action='CLOSE' and repair_id='"
            + item["id"]
            + "'"
        )
        == "1"
    )
    print("P04 OK 403/403 200/409", lab.counts(), flush=True)


def expiry(lab):
    lab.stop("api")
    lab.start("api", B3_CLOCK="fixture")
    eventually(lambda: lab.health() == 200)
    call = lab.call
    ids = [call("photos", "A-O", png(i), f"draft{i}", 201)["id"] for i in (1, 2)]
    item = call("repairs", "A-O", REPORT, "ttl", 201)
    before = lab.snapshot()
    assert (
        call(
            "repairs",
            "A-O",
            REPORT | {"attachmentIds": [ids[0], "a" * 32]},
            "missing",
            409,
        )["code"]
        == "PHOTO_UNAVAILABLE"
    )
    assert before == lab.snapshot()
    lab.clock(T0 + DAY - 1)
    assert item == call("repairs", "A-O", REPORT, "ttl")
    call("repairs", "A-O", REPORT | {"attachmentIds": ids[:1]}, "last", 201)
    eventually(lambda: lab.sql("select count(*) from jobs where result='MATCH'") == "2")
    before = lab.snapshot()
    for delta in (0, 1):
        lab.clock(T0 + DAY + delta)
        assert call("repairs", "A-O", REPORT, "ttl", 409)["code"] == "RETRY_EXPIRED"
        assert (
            call("repairs", "A-O", REPORT | {"attachmentIds": ids[1:]}, "expired", 409)[
                "code"
            ]
            == "PHOTO_UNAVAILABLE"
        )
    assert before == lab.snapshot()
    lab.shutdown()
    print("P05 OK -1/0/+1 ms", lab.counts(), flush=True)


def interrupt(lab):
    lab.start("worker", B3_PAUSE_CLAIM="fixture")
    lab.start("api")
    eventually(lambda: lab.health() == 200)
    photo = lab.call("photos", "A-O", png(3), "retryphoto", 201)["id"]
    lab.call("repairs", "A-O", REPORT | {"attachmentIds": [photo]}, "reclaim", 201)
    query = f"select attempts,result from jobs where photo_id='{photo}'"
    eventually(lambda: lab.sql(query) == "1|")
    lab.stop("worker")
    before = lab.counts()
    eventually(lambda: lab.health() == 503)
    assert lab.health("live") == 200
    lab.shutdown()
    lab.compose("restart", "db")
    lab.compose("up", "-d", "--wait")
    addr = lab.compose("port", "db", "5432").decode().strip()
    assert addr.startswith("127.0.0.1:")
    lab.cfg["B3_DB_PORT"] = addr.split(":")[1]
    lab.boot()
    eventually(lambda: lab.sql(query) == "2|MATCH")
    assert before == lab.counts()
    events = [
        json.loads(line)["event"]
        for line in (lab.home / "worker.log").read_text().splitlines()
        if photo in line
    ]
    assert events == ["claimed", "claimed", "checked"], events
    print("P06 OK", photo, before, lab.counts(), events, flush=True)


def restore(lab):
    history = lab.call(HISTORY)
    lab.shutdown()
    assert (
        lab.sql("select count(*) from jobs where result is distinct from 'MATCH'")
        == "0"
    )
    before = lab.snapshot()
    backup = RUN / "backup"
    shutil.copytree(lab.files, backup / "files")
    (backup / "config.json").write_text(json.dumps(lab.cfg))
    dump = backup / "db.dump"
    dump.write_bytes(
        lab.compose("exec", "-T", "db", "pg_dump", "-U", "b3", "-Fc", "-d", lab.db)
    )
    target = Lab("restore")
    try:
        target.cfg["B3_SESSION_MODE"] = json.loads(
            (backup / "config.json").read_text()
        )["B3_SESSION_MODE"]
        target.setup(dump.read_bytes())
        omitted = (
            target.sql("select id from photo where repair_id is not null limit 1")
            + ".png"
        )
        for f in (backup / "files").glob("*.png"):
            if f.name != omitted:
                shutil.copy2(f, target.files)
        target.reject(reason="PHOTO_MISMATCH")
        shutil.copy2(backup / "files" / omitted, target.files)
        target.boot()
        assert before == target.snapshot() and lab.counts() == target.counts()
        assert history == target.call(HISTORY)
        target.call("repairs", "A-O", REPORT, "restore", 201)
        assert len(target.call(HISTORY)["items"]) == len(history["items"]) + 1
        assert before == lab.snapshot()
        print(
            "P07 OK",
            lab.counts(),
            target.counts(),
            len(before["files"]),
            "SHA256",
            flush=True,
        )
    finally:
        target.cleanup()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--serve", action="store_true")
    args = parser.parse_args()
    build()
    lab = Lab("test")
    print("Run", ID, flush=True)
    try:
        lab.setup()
        lab.boot()
        with closing(HTTPConnection("127.0.0.1", lab.port, timeout=5)) as c:
            c.request("GET", "/")
            assert b'id="root"' in c.getresponse().read()
        print("P01 local startup OK", flush=True)
        if args.serve:
            print(f"http://127.0.0.1:{lab.port}/ Ctrl+C to stop", flush=True)
            try:
                while True:
                    time.sleep(1)
            except KeyboardInterrupt:
                return
        config(lab)
        web(lab)
        race(lab)
        expiry(lab)
        interrupt(lab)
        restore(lab)
    finally:
        lab.cleanup()


if __name__ == "__main__":
    main()
