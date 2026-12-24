"""B6 usable, stage 1 (S01-S07): real API, isolated PostgreSQL, generated data only."""

import argparse
import base64
import hashlib
import json
import secrets
import socket
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from http.client import HTTPConnection
from threading import Barrier, Event

from catalog import APP, DIST, HERE, b3, base
from catalog_api import parallel
from check_import import create
from cycle_lab import CREATE, CycleLab, build_cycle, command
from flow_lab import build_flow, seed
from import_lab import ImportLab, sql_source
from life_lab import T, assign, asset, book, decision
from plan_lab import NEW

DAY = 86_400_000
NEW_FILES = ("usable.sql", "usable_cycle.sql")
REPAIR = {"equipmentId": "001", "description": "Đèn báo lỗi"}
WHY = "Nghỉ ca, giao người khác"
MINUTE = 60_000


class UsableLab(CycleLab):
    extras = NEW_FILES

    def boot_import(self, seed=True, fixture=True):
        if seed:
            files = ("journal", "plan", "cycle", "batch", "offline")
            for schema in [f + ".sql" for f in files] + list(self.extras):
                self.sql(sql_source(schema))
        ImportLab.boot_import(self, seed, fixture)

    def restart_api(self):
        self.stop("api")
        self.start("api", B3_CLOCK="fixture")
        base["wait"](lambda: self.health() == 200, 25)

    def http(self, path, token=None, body=None, key=None, method=None, raw=None):
        """Any route, returning (status, body, headers) without assumptions."""
        headers = {}
        if token:
            headers["Authorization"] = "Bearer " + token
        if key:
            headers["Idempotency-Key"] = key
        data = raw
        if body is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(body).encode()
        with closing(HTTPConnection("127.0.0.1", self.port, timeout=15)) as c:
            c.request(method or ("GET" if data is None else "POST"), path, data, headers)
            r = c.getresponse()
            return r.status, json.loads(r.read() or b"null"), dict(r.getheaders())

    def signin(self, username, password, site="A"):
        return self.http(
            "/v2/login",
            body={"site": site, "username": username, "password": password},
        )

    def ticket(self, operator, key, equipment="001", **extra):
        body = {**REPAIR, "equipmentId": equipment, **extra}
        return self.call("repairs", operator, body, key, 201)

    def assigned_to(self, manager, ticket, person="A-NV03"):
        return self.call(
            f"repairs/{ticket['id']}/assign",
            manager,
            {"version": 1, "assignee": person},
            "assign-" + ticket["id"],
        )

    def reassign(self, token, rid, version, person, key, status=200, reason=WHY):
        code, value, _ = self.http(
            f"/v2/repairs/{rid}/reassign",
            token,
            {"version": version, "assignee": person, "reason": reason},
            key,
        )
        assert code in (status if isinstance(status, tuple) else (status,)), (
            code,
            value,
        )
        return value

    def entries(self, kind="api"):
        text = (self.home / (kind + ".log")).read_text(encoding="utf-8")
        rows = []
        for line in text.splitlines():
            row = json.loads(line)
            assert row["time"].endswith("Z") and "T" in row["time"], line
            rows.append(row)
        return rows

    def admin(self, statement):
        return self.compose(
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
            "postgres",
            data=statement.encode(),
        ).decode()

    def node(self, script, timeout=60):
        """Run compiled server modules against this lab's database."""
        prelude = f"const APP={json.dumps(str(APP))};"
        return b3["run"](
            "node", "-e", prelude + script, env=self.env(), timeout=timeout
        ).decode()

    def hold(self, statement):
        """Keep a psql transaction open. Returns a function that commits it."""
        process = subprocess.Popen(
            [
                "docker",
                "compose",
                "--project-name",
                self.project,
                "--file",
                str(APP / "compose.yaml"),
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
            ],
            env=self.env(),
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
        )
        process.stdin.write(f"BEGIN; {statement}; SELECT 'held';\n".encode())
        process.stdin.flush()
        while True:
            line = process.stdout.readline()
            assert line, "psql ended before taking the lock"
            if line.strip() == b"held":
                break

        def release(last="COMMIT"):
            process.stdin.write(f"{last};\n".encode())
            process.stdin.close()
            assert process.wait(20) == 0

        return release

    def waiting(self, count=1):
        base["wait"](
            lambda: (
                int(
                    self.sql(
                        "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock'"
                    )
                )
                >= count
            ),
            10,
        )


def rows(lab, query):
    return json.loads(lab.sql(f"SELECT coalesce(json_agg(q),'[]') FROM ({query}) q"))


# ---------------------------------------------------------------- S01


def photo_body(png):
    head = (
        b"--boundary\r\nContent-Disposition: form-data; name=\"file\"; "
        b'filename="sample.png"\r\nContent-Type: image/png\r\n\r\n'
    )
    return head + png + b"\r\n--boundary--\r\n"


def partial(lab, path, token, body, sent, kind="application/json", key=None):
    """Send the headers and the first `sent` bytes of a body. Returns (socket, rest)."""
    head = f"POST {path} HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: {kind}\r\n"
    if token:
        head += f"Authorization: Bearer {token}\r\n"
    if key:
        head += f"Idempotency-Key: {key}\r\n"
    head += f"Content-Length: {len(body)}\r\n\r\n"
    s = socket.create_connection(("127.0.0.1", lab.port), timeout=80)
    s.sendall(head.encode() + body[:sent])
    return s, body[sent:]


def answer(s):
    data = b""
    while True:
        end = data.find(b"\r\n\r\n")
        if end >= 0:
            lines = data[:end].decode("latin1").split("\r\n")
            headers = dict(x.lower().split(": ", 1) for x in lines[1:])
            body = data[end + 4 :]
            length = int(headers.get("content-length", 0))
            if len(body) >= length:
                return int(lines[0].split()[1]), json.loads(body[:length] or b"null")
        chunk = s.recv(4096)
        assert chunk, data
        data += chunk


def closed_after(s, started):
    """Seconds until the server closes the connection, and whatever it sent."""
    data = b""
    s.settimeout(90)
    try:
        while chunk := s.recv(4096):
            data += chunk
    except ConnectionError:
        pass
    s.close()
    return time.monotonic() - started, data


def stalled_bodies(lab):
    a, op, admin = map(lab.login, ["A-M", "A-NV01", "A-D"])
    before = lab.counts()
    files = sorted(p.name for p in lab.files.iterdir())
    report = json.dumps(REPAIR).encode()
    picture = photo_body(b3["png"]())
    open_requests = []
    for i in range(8):
        open_requests.append(partial(lab, "/v1/repairs", op, report, 10, key=f"s{i}"))
        open_requests.append(
            partial(
                lab,
                "/v1/photos",
                op,
                picture,
                90,
                "multipart/form-data; boundary=boundary",
                f"p{i}",
            )
        )
    assert len(open_requests) == 16
    time.sleep(0.5)
    started = time.monotonic()
    assert (
        lab.sql(
            "SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() "
            "AND pid<>pg_backend_pid() AND state LIKE 'idle in transaction%'"
        )
        == "0"
    )
    assert lab.http("/v2/workshop", a)[0] == 200
    assert lab.signin("B-M", lab.accounts["B-M"], "B")[0] == 200
    assert lab.health() == 200
    assert lab.http("/v2/accounts/A-NV01/lock", admin, {})[0] == 200
    assert time.monotonic() - started < 10
    assert (
        lab.sql("SELECT active FROM member WHERE site='A' AND id='A-NV01'") == "f"
    )
    for s, rest in open_requests:
        s.sendall(rest)
    for s, _ in open_requests:
        status, body = answer(s)
        assert status == 401 and body["code"] == "SESSION", (status, body)
        s.close()
    assert lab.counts() == before
    assert sorted(p.name for p in lab.files.iterdir()) == files
    # Stands in for the unlock route, which S06 tests on its own.
    lab.sql("UPDATE member SET active=true WHERE site='A' AND id='A-NV01'")
    print("S01a 16 half-sent requests hold nothing; after lock all 401 OK", flush=True)


def every_body_route(lab):
    """No body is read without a session and the right role; limits stay per route."""
    a, b, op, tech, admin = map(
        lab.login, ["A-M", "B-M", "A-NV01", "A-NV03", "A-D"]
    )
    x = "0" * 32
    routes = {
        "/v1/photos": (op, a, 69_632),
        "/v1/repairs": (op, a, 16_384),
        f"/v1/repairs/{x}/assign": (a, op, 16_384),
        f"/v1/repairs/{x}/close": (tech, a, 16_384),
        "/v2/offline-key": (op, a, 16_384),
        "/v2/batch": (a, op, 65_536),
        "/v2/cycle": (a, op, 16_384),
        "/v2/plan": (a, op, 16_384),
        "/v2/journal": (tech, a, 16_384),
        f"/v2/repairs/{x}/reassign": (a, op, 16_384),
        "/v2/life/assign": (a, op, 16_384),
        "/v2/logout": (op, None, 16_384),
        "/v2/logout-all": (op, None, 16_384),
        "/v2/accounts": (admin, a, 16_384),
        "/v2/accounts/A-NV02/rename": (admin, a, 16_384),
        "/v2/accounts/A-NV02/lock": (admin, a, 16_384),
        "/v2/accounts/A-NV02/unlock": (admin, a, 16_384),
        "/v2/accounts/A-NV02/password": (admin, a, 16_384),
        "/v2/grants": (a, op, 16_384),
        f"/v2/grants/{x}/revoke": (a, op, 16_384),
        "/v2/qr": (a, op, 16_384),
        "/v2/lookup": (a, admin, 16_384),
        "/v2/import/preview": (a, op, 7 * 1024 * 1024),
        "/v2/import/confirm": (a, op, 7 * 1024 * 1024),
    }
    before = lab.counts()

    def early(path, token, length):
        # Only headers are sent: an answer proves the body was not awaited.
        head = (
            f"POST {path} HTTP/1.1\r\nHost: 127.0.0.1\r\nIdempotency-Key: e1\r\n"
            f"Content-Type: application/json\r\nContent-Length: {length}\r\n"
        )
        if token:
            head += f"Authorization: Bearer {token}\r\n"
        with socket.create_connection(("127.0.0.1", lab.port), timeout=5) as s:
            s.sendall((head + "\r\n").encode())
            return answer(s)

    for path, (right, wrong, limit) in routes.items():
        assert early(path, None, 100)[0] == 401, path
        assert early(path, "0" * 64, limit + 1)[0] == 401, path
        if wrong:
            assert early(path, wrong, 100)[1]["code"] == "ROLE", path
        if "photos" not in path:
            assert early(path, right, limit + 1)[1]["code"] == "SIZE", path
    # A body that passes the declared check but is not JSON keeps its old codes.
    assert lab.http("/v1/repairs", op, key="k", raw=b"{}", method="POST")[0] == 415
    status, value, _ = lab.http("/v2/import/preview", a, raw=b"{", method="POST")
    assert status == 415, value
    with closing(HTTPConnection("127.0.0.1", lab.port, timeout=8)) as c:
        c.request(
            "POST",
            "/v2/import/preview",
            b"{",
            {"Authorization": "Bearer " + a, "Content-Type": "application/json"},
        )
        r = c.getresponse()
        assert r.status == 400 and json.loads(r.read())["code"] == "IMPORT_INVALID"
    assert lab.counts() == before
    print("S01b", len(routes), "body routes refuse before reading; limits OK", flush=True)


def time_limits(lab):
    op = lab.login("A-NV01")
    before = lab.counts()
    long_body = json.dumps({**REPAIR, "description": "x" * 400}).encode()
    results = {}

    def stall():
        started = time.monotonic()
        s, _ = partial(lab, "/v1/repairs", op, long_body, 20, key="stall")
        results["stall"] = closed_after(s, started)

    def trickle():
        started = time.monotonic()
        s, rest = partial(lab, "/v1/repairs", op, long_body, 20, key="trickle")
        done = threading.Event()

        def feed():
            position = 0
            while not done.wait(5):
                try:
                    s.sendall(rest[position : position + 1])
                except OSError:
                    return
                position += 1

        sender = threading.Thread(target=feed)
        sender.start()
        results["trickle"] = closed_after(s, started)
        done.set()
        sender.join()

    def headers():
        started = time.monotonic()
        s = socket.create_connection(("127.0.0.1", lab.port), timeout=80)
        s.sendall(b"POST /v1/repairs HTTP/1.1\r\nHost: 127.0.0.1\r\n")
        results["headers"] = closed_after(s, started)

    def unread():
        # Refused without a session; the unsent body must not keep the connection.
        started = time.monotonic()
        s, _ = partial(lab, "/v1/repairs", None, long_body, 20)
        results["unread"] = closed_after(s, started)

    threads = [threading.Thread(target=f) for f in (stall, trickle, headers, unread)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(100)
    seconds = {name: round(value[0], 1) for name, value in results.items()}
    assert 14 <= seconds["stall"] <= 19, seconds
    assert 59 <= seconds["trickle"] <= 64, seconds
    assert 14 <= seconds["headers"] <= 19, seconds
    assert seconds["unread"] <= 19, seconds
    assert results["unread"][1].startswith(b"HTTP/1.1 401")
    assert lab.counts() == before and lab.health() == 200
    timed_out = [x for x in lab.entries() if x.get("status") == 408]
    assert len(timed_out) == 2 and not [x for x in lab.entries() if x["event"] == "error"]
    print("S01c idle 15 s, total 60 s closed, nothing written", seconds, flush=True)


def broken_transactions(lab):
    op = lab.login("A-NV01")
    scope = "hashtextextended('A:A-NV01:report:cut',0)"
    process = lab.processes["api"]
    before = lab.counts()
    release = lab.hold(f"SELECT pg_advisory_xact_lock({scope})")
    with ThreadPoolExecutor(1) as pool:
        sent = pool.submit(lab.http, "/v1/repairs", op, REPAIR, "cut")
        lab.waiting()
        lab.sql(
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity "
            "WHERE wait_event_type='Lock' AND pid<>pg_backend_pid()"
        )
        status, value, _ = sent.result(20)
    release()
    assert status == 500 and value["code"] == "INTERNAL", (status, value)
    assert lab.counts() == before and process.poll() is None
    assert lab.http("/v1/repairs", op, REPAIR, "cut")[0] == 201
    # Ended between two statements, and left idle past the limit: transact() must survive both.
    out = lab.node("""
const {transact}=require(APP+'/dist/http.js'), {pool}=require(APP+'/dist/runtime.js');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const fails=work=>transact(work).then(()=>{throw Error('committed')},e=>e.message);
(async()=>{
  console.log('ended', await fails(async db=>{
    const {rows}=await db.query('SELECT pg_backend_pid() AS pid');
    await pool.query('SELECT pg_terminate_backend($1)',[rows[0].pid]);
    await sleep(500); await db.query('SELECT 1');
  }));
  console.log('idle', await fails(async db=>{ await db.query('SELECT 1'); await sleep(6500); await db.query('SELECT 1'); }));
  const {rows:[settings]}=await pool.query(`SELECT current_setting('statement_timeout') s,
    current_setting('lock_timeout') l, current_setting('idle_in_transaction_session_timeout') i`);
  console.log(JSON.stringify(settings));
  await pool.end();
})();
""")
    assert "ended " in out and "idle " in out, out
    assert '{"s":"4s","l":"3s","i":"5s"}' in out, out
    print("S01d connection ended mid-transaction, process still serves; limits 4/3/5 s OK", flush=True)


# ---------------------------------------------------------------- S02


def error_logs(lab):
    a, op = lab.login("A-M"), lab.login("A-NV01")
    marker = "ZZMARK" + secrets.token_hex(8)
    lab.sql("""
CREATE FUNCTION probe() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.description LIKE 'TYPE %' THEN PERFORM substr(NEW.description, 6)::integer; END IF;
  IF NEW.description LIKE 'RAISE %' THEN
    RAISE EXCEPTION '%', NEW.description || E'\\n    at ' || NEW.description || ' (C:\\\\x:1:1)';
  END IF;
  IF NEW.description LIKE 'SLOW %' THEN PERFORM pg_sleep(8); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER probe BEFORE INSERT ON repair FOR EACH ROW EXECUTE FUNCTION probe();
ALTER TABLE repair ADD CONSTRAINT probe_check CHECK (description NOT LIKE 'CHECK %');
CREATE UNIQUE INDEX probe_unique ON repair(description) WHERE description LIKE 'DUP %';
""")
    lab.ticket(op, "dup1", description="DUP " + marker)

    def failing(kind, key):
        started = time.monotonic()
        status, value, headers = lab.http(
            "/v1/repairs", op, {**REPAIR, "description": f"{kind} {marker}"}, key
        )
        assert status == 500 and value["code"] == "INTERNAL", (kind, status, value)
        (entry,) = [
            x
            for x in lab.entries()
            if x["event"] == "error" and x["requestId"] == value["requestId"]
        ]
        assert entry["operation"] == "report" and entry["error"] == "DatabaseError"
        assert any("dist" in frame and "api.js" in frame for frame in entry["at"]), entry
        assert not any(str(APP) in frame for frame in entry["at"])
        return entry, time.monotonic() - started

    entry, _ = failing("TYPE", "type")
    assert entry["sqlstate"] == "22P02"
    entry, _ = failing("CHECK", "check")
    assert (entry["sqlstate"], entry["constraint"], entry["table"]) == (
        "23514",
        "probe_check",
        "repair",
    )
    entry, _ = failing("DUP", "dup2")
    assert (entry["sqlstate"], entry["constraint"]) == ("23505", "probe_unique")
    entry, _ = failing("RAISE", "raise")
    assert entry["sqlstate"] == "P0001"
    entry, elapsed = failing("SLOW", "slow")
    assert entry["sqlstate"] == "57014" and elapsed < 4.9, (entry, elapsed)
    release = lab.hold("LOCK TABLE repair IN ACCESS EXCLUSIVE MODE")
    status, value, _ = lab.http("/v1/repairs", op, REPAIR, "locked")
    release()
    assert status == 500
    assert [
        x["sqlstate"]
        for x in lab.entries()
        if x["event"] == "error" and x["requestId"] == value["requestId"]
    ] == ["55P03"]
    for name in ("api", "worker"):
        lab.entries(name)
        text = (lab.home / (name + ".log")).read_text(encoding="utf-8")
        assert marker not in text and "Đèn" not in text and "A-NV01" not in text
    lab.sql(
        "DROP TRIGGER probe ON repair; DROP FUNCTION probe; DROP INDEX probe_unique;"
        "ALTER TABLE repair DROP CONSTRAINT probe_check"
    )
    lab.sensitive_logs()
    # A startup failure is a JSON line too, and names only the setting.
    broken = subprocess.run(
        ["node", APP / "dist/main.js", "api"],
        env=lab.env() | {"B3_PORT": "x"},
        capture_output=True,
        timeout=10,
        check=False,
    )
    failure = json.loads(broken.stderr.decode().strip())
    assert broken.returncode == 1 and failure["reason"] == "B3_PORT" and failure["time"]
    print("S02 500 entries: type, check, unique, raise, timeouts; marker absent OK", flush=True)


# ---------------------------------------------------------------- S04


def ready(lab):
    try:
        with closing(HTTPConnection("127.0.0.1", lab.port, timeout=10)) as c:
            c.request("GET", "/health/ready")
            return c.getresponse().status
    except OSError:
        return 0


def outage(lab):
    op = lab.login("A-NV01")
    api, worker = lab.processes["api"], lab.processes["worker"]
    for attempt, mode in enumerate(("refused", "frozen")):
        photo = lab.call("photos", op, b3["png"](attempt + 1), mode, 201)["id"]
        # The claim is held back so the job is still waiting when the database goes away.
        lab.sql(
            "ALTER TABLE jobs ALTER lease_until SET DEFAULT clock_timestamp()+interval '6 seconds'"
        )
        lab.ticket(op, "t" + mode, attachmentIds=[photo])
        job = f"SELECT attempts, coalesce(result,'') AS result FROM jobs WHERE photo_id='{photo}'"
        assert rows(lab, job) == [{"attempts": 0, "result": ""}]
        errors = len([x for x in lab.entries("worker") if x["event"] == "worker_error"])
        if mode == "refused":
            lab.admin(f"ALTER DATABASE {lab.db} ALLOW_CONNECTIONS false")
            lab.admin(
                "SELECT pg_terminate_backend(pid) FROM pg_stat_activity "
                f"WHERE datname='{lab.db}' AND pid<>pg_backend_pid()"
            )
        else:
            lab.compose("pause", "db")
        base["wait"](lambda: ready(lab) == 503, 30)
        time.sleep(14 if mode == "refused" else 9)
        assert api.poll() is None and worker.poll() is None and ready(lab) == 503
        if mode == "refused":
            lab.admin(f"ALTER DATABASE {lab.db} ALLOW_CONNECTIONS true")
        else:
            lab.compose("unpause", "db")
        base["wait"](lambda: ready(lab) == 200, 30)
        base["wait"](lambda: rows(lab, job) == [{"attempts": 1, "result": "MATCH"}], 30)
        entries = lab.entries("worker")
        retries = [x for x in entries if x["event"] == "worker_error"][errors:]
        waits = [x["retryMs"] for x in retries]
        assert waits and max(waits) <= 5000, waits
        if mode == "refused":
            assert waits[:6] == [250, 500, 1000, 2000, 4000, 5000], waits
        assert [x["event"] for x in entries if x.get("job") == photo] == [
            "claimed",
            "checked",
        ]
        assert lab.processes["worker"] is worker and worker.poll() is None
        print("S04", mode, "503 then 200, same processes, one result, waits", waits, flush=True)
    lab.sql("ALTER TABLE jobs ALTER lease_until DROP DEFAULT")
    lab.sensitive_logs()


# ---------------------------------------------------------------- S03


def throttle_unit(lab):
    out = lab.node("""
const crypto=require('node:crypto'), scrypt=crypto.scrypt, assert=require('node:assert/strict');
let now=0, most=0;
crypto.scrypt=(p,s,n,done)=>{ most=Math.max(most,++now); scrypt(p,s,n,(e,k)=>{now--;done(e,k);}); };
const m=require(APP+'/dist/passwords.js');
(async()=>{
  const salt=Buffer.alloc(16);
  await Promise.all(Array.from({length:12},()=>m.passwordHash('x',salt)));
  assert.equal(most,2);
  const all=await Promise.allSettled(Array.from({length:40},()=>m.admitPasswordWork(()=>m.passwordHash('x',salt))));
  assert.equal(all.filter(x=>x.status==='fulfilled').length,34);
  assert(all.filter(x=>x.status==='rejected').every(x=>x.reason.status===429&&x.reason.code==='BUSY'));
  assert.equal(most,2);
  // One name: attempts take turns, a bounded number wait, a failure does not stop the next one.
  let active=0, order=[];
  const turns=await Promise.allSettled(Array.from({length:40},(_,i)=>m.oneAtATime('n',async()=>{
    assert.equal(++active,1); await new Promise(r=>setImmediate(r)); active--; order.push(i);
    if(i%2)throw Error('x'); return i;
  })));
  assert.deepEqual(order,Array.from({length:32},(_,i)=>i));
  assert.equal(turns.filter(x=>x.reason?.code==='BUSY').length,8);
  assert.equal(await m.oneAtATime('n',async()=>'again'),'again');
  // Capacity 3: expired names go first, then the least recent name that is not blocked.
  const t=m.createThrottle(3), MIN=60000;
  t.fail('old',0);
  for(let i=0;i<5;i++)t.fail('blocked',59*MIN+i);
  t.fail('plain',59*MIN+10);
  t.fail('new',60*MIN);
  assert.deepEqual(t.keys(),['blocked','plain','new']);
  t.fail('next',60*MIN);
  assert.deepEqual(t.keys(),['blocked','new','next']);
  assert.throws(()=>t.check('blocked',60*MIN),e=>e.status===429);
  // Every name blocked: the size limit still holds.
  const full=m.createThrottle(2);
  for(const name of ['a','b'])for(let i=0;i<5;i++)full.fail(name,i);
  full.fail('c',10);
  assert.deepEqual(full.keys(),['b','c']);
  console.log('unit ok');
})();
""")
    assert "unit ok" in out, out


def refused(lab, username, password, site="A"):
    status, value, headers = lab.signin(username, password, site)
    value.pop("requestId", None)
    return status, value, headers.get("Retry-After")


def clear_blocks(lab):
    """The counters live in memory, so a restart empties them."""
    lab.restart_api()


def guessing(lab):
    wrong = "not-the-password"
    sessions = "SELECT count(*) FROM identity_session"
    open_session = lab.login("A-NV02")
    barrier = Barrier(20)

    def guess(_):
        barrier.wait(10)
        return refused(lab, "A-NV02", wrong)

    with ThreadPoolExecutor(20) as pool:
        results = list(pool.map(guess, range(20)))
    statuses = sorted(x[0] for x in results)
    assert statuses == [401] * 5 + [429] * 15, statuses
    count = lab.sql(sessions)
    assert refused(lab, "A-NV02", lab.accounts["A-NV02"]) == (
        429,
        {"code": "TOO_MANY", "message": "TOO_MANY", "retryAfter": 60},
        "60",
    )
    assert lab.sql(sessions) == count
    assert lab.http("/v2/session", open_session)[0] == 200
    started = time.monotonic()
    for _ in range(10):
        lab.signin("A-NV02", lab.accounts["A-NV02"])
    blocked_time = (time.monotonic() - started) / 10
    assert blocked_time < 0.04, blocked_time
    # A locked account, an unknown name and an unknown site answer exactly like a real one.
    lab.http("/v2/accounts/A-NV04/lock", lab.login("A-D"), {})
    names = [("A", "A-M"), ("A", "ghost"), ("A", "A-NV04"), ("Z", "A-M")]
    series = []
    medians = []
    for site, name in names:
        replies, times = [], []
        password = lab.accounts.get(name) if name == "A-NV04" else wrong
        for _ in range(6):
            started = time.monotonic()
            replies.append(refused(lab, name, password, site))
            times.append(time.monotonic() - started)
        series.append(replies)
        medians.append(sorted(times[:5])[2])
    assert all(x == series[0] for x in series), series
    assert [x[0] for x in series[0]] == [401] * 5 + [429]
    assert min(medians) > 0.5 * medians[0], medians
    lab.sql("UPDATE member SET active=true WHERE site='A' AND id='A-NV04'")
    print("S03a 20 at once: 5 counted; real, unknown, locked, foreign alike", flush=True)


def server_errors_not_counted(lab):
    password = lab.accounts["A-NV03"]
    # Fails while reading the account, before the password is looked at.
    release = lab.hold("LOCK TABLE account IN ACCESS EXCLUSIVE MODE")
    assert lab.signin("A-NV03", "not-the-password")[0] == 500
    release()
    # Fails after the password was accepted.
    lab.sql(
        "CREATE FUNCTION deny() RETURNS trigger LANGUAGE plpgsql AS "
        "$$BEGIN RAISE EXCEPTION 'denied'; END$$;"
        "CREATE TRIGGER deny BEFORE INSERT ON identity_session FOR EACH ROW EXECUTE FUNCTION deny()"
    )
    assert [lab.signin("A-NV03", password)[0] for _ in range(6)] == [500] * 6
    lab.sql("DROP TRIGGER deny ON identity_session; DROP FUNCTION deny")
    assert [refused(lab, "A-NV03", "not-the-password")[0] for _ in range(4)] == [401] * 4
    assert lab.signin("A-NV03", password)[0] == 200
    print("S03f server errors are not counted as wrong passwords", flush=True)


def block_times(lab):
    wrong = "not-the-password"
    at = T + 100_000

    def clock(ms):
        lab.clock(ms)

    def attempt(password=wrong, name="A-NV01"):
        return refused(lab, name, password)

    clock(at)
    for _ in range(5):
        assert attempt()[0] == 401
    clock(at + MINUTE - 1)
    assert attempt()[2] == "1" and attempt(lab.accounts["A-NV01"])[0] == 429
    clock(at + MINUTE)
    seen = []
    at += MINUTE
    for _ in range(5):
        # One wrong password after each block, then the edge just before and at its end.
        assert attempt()[0] == 401
        status, value, _ = attempt()
        seen.append(value["retryAfter"])
        clock(at + value["retryAfter"] * 1000 - 1)
        assert attempt()[0] == 429
        at += value["retryAfter"] * 1000
        clock(at)
    assert seen == [120, 240, 480, 900, 900], seen
    assert attempt(lab.accounts["A-NV01"])[0] == 200
    for _ in range(4):
        assert attempt()[0] == 401
    assert attempt(lab.accounts["A-NV01"])[0] == 200
    for _ in range(4):
        assert attempt()[0] == 401
    clock(at + 60 * MINUTE - 1)
    assert attempt()[0] == 401 and attempt()[0] == 429
    at += 120 * MINUTE
    clock(at)
    for _ in range(4):
        assert attempt()[0] == 401
    at += 60 * MINUTE
    clock(at)
    for _ in range(5):
        assert attempt()[0] == 401
    assert attempt()[0] == 429
    clock(T)
    clear_blocks(lab)
    print("S03b blocks 1,2,4,8,15,15 min; exact edges; success and 60 min reset", flush=True)


def queue_bound(lab):
    barrier = Barrier(70)

    def guess(i):
        barrier.wait(20)
        return refused(lab, f"nobody{i}", "not-the-password")

    with ThreadPoolExecutor(70) as pool:
        results = list(pool.map(guess, range(70)))
    codes = [x[1]["code"] for x in results]
    assert set(codes) == {"SESSION", "BUSY"}, set(codes)
    assert codes.count("SESSION") >= 34
    assert all(x[0] == 429 and x[2] == "5" for x in results if x[1]["code"] == "BUSY")
    assert lab.login("A-M")
    print("S03c queue full answers 429:", codes.count("BUSY"), "of 70", flush=True)


def one_name_flood(lab):
    """A burst on one name must not use up the queue that every other name shares."""
    people = ["A-M", "B-M", "A-NV03", "A-NV04", "B-D"]
    barrier = Barrier(65)

    def send(i):
        barrier.wait(20)
        if i < 60:
            return refused(lab, "flooded", "not-the-password")[1]["code"]
        name = people[i - 60]
        return lab.signin(name, lab.accounts[name], name[0])[0]

    with ThreadPoolExecutor(65) as pool:
        results = list(pool.map(send, range(65)))
    assert results[60:] == [200] * 5, results
    codes = results[:60]
    assert codes.count("SESSION") == 5 and set(codes) <= {"SESSION", "TOO_MANY", "BUSY"}, codes
    print("S03g 60 at once on one name, five others still sign in OK", flush=True)


def old_and_new_passwords(lab):
    admin = lab.login("A-D")
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(b"abc", salt=salt, n=16384, r=8, p=1, dklen=64)
    lab.sql(
        f"UPDATE account SET password_salt='\\x{salt.hex()}', password_hash='\\x{digest.hex()}' "
        "WHERE site='A' AND member='A-NV02'"
    )
    assert lab.signin("A-NV02", "abc")[0] == 200
    accounts = lab.sql("SELECT count(*) FROM account")
    lab.sql(
        "INSERT INTO employee(site,id,member_id,role) VALUES ('A','NEW1','A-NEW1','TECH')"
    )
    short = {"employee": "NEW1", "username": "new-one", "password": "1234567"}
    assert lab.http("/v2/accounts", admin, short)[0] == 400
    assert lab.http("/v2/accounts/A-NV02/password", admin, {"password": "1234567"})[0] == 400
    assert lab.sql("SELECT count(*) FROM account") == accounts
    assert lab.signin("A-NV02", "abc")[0] == 200
    assert lab.http("/v2/accounts", admin, {**short, "password": "12345678"})[0] == 201
    assert lab.signin("new-one", "12345678")[0] == 200
    print("S03d old short password signs in; 7 refused, 8 accepted OK", flush=True)


def reset_races_login(lab):
    admin = lab.login("A-D")
    old = lab.accounts["A-NV01"]
    member = "site='A' AND member='A-NV01'"
    live = f"SELECT count(*) FROM identity_session WHERE {member} AND revoked_ms IS NULL"
    # Deterministic: the password changes after the old one was verified, before the session.
    release = lab.hold("SELECT 1 FROM member WHERE site='A' AND id='A-NV01' FOR UPDATE")
    count = lab.sql(live)
    with ThreadPoolExecutor(1) as pool:
        attempt = pool.submit(lab.signin, "A-NV01", old)
        lab.waiting()
        release(
            f"UPDATE account SET password_hash=decode(repeat('00',64),'hex') WHERE {member}; COMMIT"
        )
        assert attempt.result(20)[0] == 401
    assert lab.sql(live) == count
    password = secrets.token_hex(12)
    assert lab.http("/v2/accounts/A-NV01/password", admin, {"password": password})[0] == 200
    outcomes = []
    for i in range(12):
        fresh = secrets.token_hex(12)

        # Even rounds let the sign-in start first, odd rounds the reset.
        def one(k, current=password, new=fresh, late=(i + 1) % 2, delay=i * 0.025):
            if k == late:
                time.sleep(delay)
            if k:
                return lab.http("/v2/accounts/A-NV01/password", admin, {"password": new})
            return lab.signin("A-NV01", current)

        signed, changed = parallel(one)
        assert changed[0] == 200 and signed[0] in (200, 401), (signed, changed)
        outcomes.append(signed[0])
        # Whichever came first, no session made with the old password survives the reset.
        assert lab.sql(live) == "0"
        if signed[0] == 200:
            assert lab.http("/v2/session", signed[1]["token"])[0] == 401
        password = fresh
    assert set(outcomes) == {200, 401}, outcomes
    lab.accounts["A-NV01"] = password
    print("S03e reset against an in-flight old password:", outcomes, flush=True)


# ---------------------------------------------------------------- S06


def recovery(lab):
    admin, a, op = map(lab.login, ["A-D", "A-M", "A-NV01"])
    draft = lab.http("/v2/offline-key", op, {})[1]
    route = "/v2/accounts/A-NV01/"
    member = "site='A' AND id='A-NV01'"
    state = lambda: (
        lab.sql(f"SELECT active FROM member WHERE {member}"),
        lab.sql("SELECT md5(password_hash::text) FROM account WHERE site='A' AND member='A-NV01'"),
    )
    before = state()
    events = lab.sql("SELECT count(*) FROM identity_event")
    for action, body in [("unlock", {}), ("password", {"password": "12345678x"})]:
        path = route + action
        assert lab.http(path, None, body)[0] == 401
        for who in (a, op):
            assert lab.http(path, who, body)[0] == 403
        for target, status in [("A-D", 403), ("B-M", 404), ("B-D", 404), ("nobody", 404)]:
            assert lab.http(f"/v2/accounts/{target}/{action}", admin, body)[0] == status, target
        assert lab.http(path, admin, {**body, "x": 1})[0] == 400
    assert state() == before and lab.sql("SELECT count(*) FROM identity_event") == events

    assert lab.http(route + "lock", admin, {})[0] == 200
    assert lab.signin("A-NV01", lab.accounts["A-NV01"])[0] == 401
    # A reset does not unlock.
    password = secrets.token_hex(12)
    assert lab.http(route + "password", admin, {"password": password})[0] == 200
    assert state()[0] == "f" and lab.signin("A-NV01", password)[0] == 401
    lab.accounts["A-NV01"] = password
    assert lab.http(route + "unlock", admin, {})[0] == 200
    assert lab.http("/v2/session", op)[0] == 401
    again = lab.login("A-NV01")
    assert lab.http("/v2/offline-key", again, {})[1]["owner"] == draft["owner"]

    # Unlocking clears the counter and leaves open sessions alone.
    for _ in range(5):
        lab.signin("A-NV01", "not-the-password")
    assert lab.signin("A-NV01", password)[0] == 429
    assert lab.http(route + "unlock", admin, {})[0] == 200
    assert lab.http("/v2/session", again)[0] == 200
    assert lab.signin("A-NV01", password)[0] == 200
    # So does a reset, which also ends every session.
    for _ in range(5):
        lab.signin("A-NV01", "not-the-password")
    old, password = password, secrets.token_hex(12)
    assert lab.http(route + "password", admin, {"password": password})[0] == 200
    lab.accounts["A-NV01"] = password
    assert lab.http("/v2/session", again)[0] == 401
    assert lab.signin("A-NV01", old)[0] == 401
    fresh = lab.login("A-NV01")
    assert lab.http("/v2/offline-key", fresh, {})[1] == draft

    lab.sql("UPDATE employee SET active=false WHERE site='A' AND id='NV02'")
    assert lab.http("/v2/accounts/A-NV02/lock", admin, {})[0] == 200
    assert lab.http("/v2/accounts/A-NV02/unlock", admin, {})[0] == 200
    assert lab.sql("SELECT active FROM employee WHERE site='A' AND id='NV02'") == "f"
    assert lab.signin("A-NV02", lab.accounts["A-NV02"])[0] == 401

    logged = rows(
        lab,
        "SELECT actor,target,action,occurred_ms FROM identity_event "
        "WHERE action IN ('ACCOUNT_UNLOCK','ACCOUNT_PASSWORD') AND target='A-NV01'",
    )
    assert {(x["actor"], x["action"]) for x in logged} == {
        ("A-D", "ACCOUNT_UNLOCK"),
        ("A-D", "ACCOUNT_PASSWORD"),
    }
    assert all(x["occurred_ms"] == T for x in logged)
    dump = lab.sql("SELECT json_agg(e) FROM identity_event e")
    assert password not in dump and old not in dump
    lab.sensitive_logs()
    print("S06 unlock and reset: scope, sessions, counters, drafts, history OK", flush=True)


# ---------------------------------------------------------------- S05


def repair_row(lab, rid):
    (row,) = rows(
        lab,
        f"SELECT state,version,assignee,reassignments,work FROM repair WHERE id='{rid}'",
    )
    return row


def events(lab, rid):
    return rows(
        lab,
        "SELECT version,action,actor,reason,previous_assignee AS previous,assignee "
        f"FROM event WHERE repair_id='{rid}' ORDER BY version",
    )


def reassignment(lab):
    a, a2, b, op, one, two, admin = map(
        lab.login, ["A-M", "A-M", "B-M", "A-NV01", "A-NV03", "A-NV04", "A-D"]
    )
    ticket = lab.ticket(op, "r1")
    rid = ticket["id"]
    lab.reassign(a, rid, 1, "A-NV04", "early", 409)
    assert lab.assigned_to(a, ticket)["version"] == 2
    note = {"repairId": rid, "text": "Đã tháo đèn"}
    lab.journal(one, note, 201, key="n1")
    workshop = lambda who: lab.v2("workshop", who)
    assert workshop(a)["reassign"] is True and "reassign" not in workshop(one)

    reassign_tables = ["repair", "event", "request_result", "repair_note"]

    def state():
        return {
            t: lab.sql(f"SELECT json_agg(r ORDER BY r::text) FROM {t} r") for t in reassign_tables
        }

    before = state()
    path = f"/v2/repairs/{rid}/reassign"
    good = {"version": 2, "assignee": "A-NV04", "reason": WHY}
    for patch in [
        {"reason": " "},
        {"reason": "x" * 501},
        {"reason": 5},
        {"version": "2"},
        {"assignee": "A NV"},
        {"extra": 1},
    ]:
        assert lab.http(path, a, {**good, **patch}, "bad")[0] == 400, patch
    assert lab.http(path, a, {k: v for k, v in good.items() if k != "reason"}, "bad")[0] == 400
    assert lab.http(path, a, good)[0] == 400
    assert lab.http(path, None, good, "k")[0] == 401
    for who in (op, one, two, admin):
        assert lab.http(path, who, good, "k")[0] == 403
    assert lab.reassign(b, rid, 2, "A-NV04", "site", 404)["code"] == "NOT_FOUND"
    assert lab.reassign(a, rid, 2, "A-NV03", "same", 409)["code"] == "SAME_ASSIGNEE"
    assert lab.reassign(a, rid, 1, "A-NV04", "stale", 409)["code"] == "STALE"
    for person in ("A-NV02", "B-M", "nobody"):
        assert lab.reassign(a, rid, 2, person, "who", 404)["code"] == "TECH"
    lab.sql("UPDATE member SET active=false WHERE site='A' AND id='A-NV04'")
    assert lab.reassign(a, rid, 2, "A-NV04", "locked", 404)["code"] == "TECH"
    lab.sql("UPDATE member SET active=true WHERE site='A' AND id='A-NV04'")
    lab.sql("UPDATE employee SET active=false WHERE site='A' AND member_id='A-NV04'")
    lab.reassign(a, rid, 2, "A-NV04", "gone", 404)
    lab.sql("UPDATE employee SET active=true WHERE site='A' AND member_id='A-NV04'")
    two = lab.login("A-NV04")
    assert state() == before

    done = lab.reassign(a, rid, 2, "A-NV04", "swap", reason="  " + WHY + "  ")
    assert done == {"id": rid, "state": "ASSIGNED", "version": 3}
    assert repair_row(lab, rid) == {
        "state": "ASSIGNED",
        "version": 3,
        "assignee": "A-NV04",
        "reassignments": 1,
        "work": None,
    }
    assert events(lab, rid)[-1] == {
        "version": 3,
        "action": "REASSIGN",
        "actor": "A-M",
        "reason": WHY,
        "previous": "A-NV03",
        "assignee": "A-NV04",
    }
    # The previous technician loses the ticket at once, including replays of earlier keys.
    after = state()
    assert workshop(one)["items"] == []
    assert lab.call("equipment", one)["items"] == []
    assert lab.call("equipment/001/repairs", one)["items"] == []
    assert lab.journal(one, note, 403, key="n1")["code"] == "ASSIGNEE"
    assert lab.journal(one, note, 403, key="n2")["code"] == "ASSIGNEE"
    for version in (2, 3):
        fix = {"version": version, "work": "Xong"}
        assert lab.call(f"repairs/{rid}/close", one, fix, "old", 403)["code"] == "ASSIGNEE"
    assert state() == after
    (mine,) = workshop(two)["items"]
    assert mine["id"] == rid and [n["actor"] for n in mine["notes"]] == ["A-NV03"]
    assert lab.call("equipment/001/repairs", two)["items"] == [done]

    # Replay: the stored answer, even after later changes; other content and 24 h are refused.
    assert lab.reassign(a, rid, 2, "A-NV04", "swap") == done
    assert lab.reassign(a, rid, 2, "A-NV04", "swap", 409, "Khác")["code"] == "KEY_REUSED"
    assert lab.reassign(a, rid, 2, "A-NV03", "swap", 409)["code"] == "KEY_REUSED"
    assert lab.reassign(a, rid, 3, "A-NV03", "back")["version"] == 4
    assert lab.reassign(a, rid, 2, "A-NV04", "swap") == done
    assert lab.journal(one, note, 200, key="n1")["actor"] == "A-NV03"
    lab.clock(T + DAY - 1)
    a = lab.login("A-M")
    assert lab.reassign(a, rid, 2, "A-NV04", "swap") == done
    lab.clock(T + DAY)
    assert lab.reassign(a, rid, 2, "A-NV04", "swap", 409)["code"] == "RETRY_EXPIRED"
    lab.clock(T)
    assert repair_row(lab, rid)["assignee"] == "A-NV03"

    a, a2 = lab.login("A-M"), lab.login("A-M")
    pair = parallel(
        lambda i: lab.reassign((a, a2)[i], rid, 4, "A-NV04", f"two{i}", (200, 409))
    )
    assert sorted(x.get("code", "OK") for x in pair) == ["OK", "STALE"], pair
    assert repair_row(lab, rid)["version"] == 5
    history = next(x for x in workshop(a)["items"] if x["id"] == rid)["events"]
    changes = [x for x in history if x["action"] == "REASSIGN"]
    assert [(x["previous"], x["assignee"], x["reason"]) for x in changes] == [
        ("A-NV03", "A-NV04", WHY),
        ("A-NV04", "A-NV03", WHY),
        ("A-NV03", "A-NV04", WHY),
    ]
    assert changes[0]["previousName"] == "Thợ chính" and changes[0]["assigneeName"] == "Thợ ca sau"
    assert all("reason" not in x for x in history if x["action"] != "REASSIGN")

    two = lab.login("A-NV04")
    work = {"version": 5, "work": "Người mới hoàn thành"}
    assert lab.call(f"repairs/{rid}/close", two, work, "new-close")["version"] == 6
    lab.reassign(a, rid, 6, "A-NV03", "closed", 409)
    assert repair_row(lab, rid)["state"] == "CLOSED"
    assert events(lab, rid)[-1]["action"] == "CLOSE"

    # The old account may already be locked.
    locked = lab.ticket(op := lab.login("A-NV01"), "r2")
    lab.assigned_to(a, locked)
    assert lab.http("/v2/accounts/A-NV03/lock", lab.login("A-D"), {})[0] == 200
    assert lab.reassign(a, locked["id"], 2, "A-NV04", "locked-old")["version"] == 3
    assert lab.http("/v2/accounts/A-NV03/unlock", lab.login("A-D"), {})[0] == 200
    plain = lab.ticket(op, "plain")
    lab.assigned_to(a, plain)
    one = lab.login("A-NV03")
    lab.call(f"repairs/{plain['id']}/close", one, {"version": 2, "work": "Xong"}, "plain-end")
    assert [(x["version"], x["action"]) for x in events(lab, plain["id"])] == [
        (1, "REPORT"),
        (2, "ASSIGN"),
        (3, "CLOSE"),
    ]
    print("S05a refusals, hand-over, lost access, replay, two managers, history OK", flush=True)


def reassignment_races(lab):
    a, op, one, two = map(lab.login, ["A-M", "A-NV01", "A-NV03", "A-NV04"])
    outcomes = []
    for i in range(10):
        ticket = lab.ticket(op, f"race{i}")
        rid = ticket["id"]
        lab.assigned_to(a, ticket)

        def side(k, delay=(i % 5) * 0.006):
            if k == 0:
                if i % 2:
                    time.sleep(delay)
                return lab.http(
                    f"/v1/repairs/{rid}/close", one, {"version": 2, "work": "Xong"}, f"c{i}"
                )[:2]
            if not i % 2:
                time.sleep(delay)
            body = {"version": 2, "assignee": "A-NV04", "reason": WHY}
            return lab.http(f"/v2/repairs/{rid}/reassign", a, body, f"m{i}")[:2]

        closed, moved = parallel(side)
        winner = [name for name, r in (("close", closed), ("reassign", moved)) if r[0] == 200]
        assert len(winner) == 1, (closed, moved)
        row = repair_row(lab, rid)
        if winner == ["close"]:
            assert moved[1]["code"] in ("STALE", "STATE")
            assert (row["state"], row["version"], row["assignee"]) == ("CLOSED", 3, "A-NV03")
        else:
            assert closed[1]["code"] == "ASSIGNEE"
            assert (row["state"], row["version"], row["assignee"]) == ("ASSIGNED", 3, "A-NV04")
        assert len(events(lab, rid)) == 3
        outcomes += winner
    print("S05b close against reassign, one winner each:", outcomes, flush=True)


def reassignment_keeps_schedule(lab):
    a, one, two = map(lab.login, ["A-M", "A-NV03", "A-NV04"])
    rid = lab.post(a, {**NEW, "description": "Kế hoạch có lịch"}, "p1")["id"]
    lab.call(f"repairs/{rid}/assign", a, {"version": 1, "assignee": "A-NV03"}, "p-assign")
    cid = lab.cycle(a, {**CREATE, "system": "Phanh"}, "c1")["id"]
    lab.cycle(a, command(cid, 1, "LINK", repairId=rid), "c2")
    lab.reassign(a, rid, 2, "A-NV04", "p-move")
    lab.call(f"repairs/{rid}/close", two, {"version": 3, "work": "Đã bảo dưỡng"}, "p-end")
    item = lab.item(a, cid)
    assert item["revision"] == 3 and item["repairId"] is None
    last = item["history"][-1]
    assert (last["action"], last["actor"], last["data"]["repairId"]) == (
        "COMPLETE",
        "A-NV04",
        rid,
    )
    print("S05c linked schedule completes when the new person closes OK", flush=True)


# ---------------------------------------------------------------- S07


def schedules(lab, site, equipment):
    return rows(
        lab,
        "SELECT id,system,kind,job,months,hours::float8 AS hours,completed::text AS completed,"
        "completed_meter AS done_meter,current_meter,confirmed_meter,confirmed_elapsed,"
        "meter_review,revision,repair_id,arrived_ms FROM maintenance_cycle "
        f"WHERE site='{site}' AND equipment='{equipment}' ORDER BY system",
    )


def cycle_events(lab, site, cycle):
    return rows(
        lab,
        "SELECT revision,action,actor,reason,data FROM maintenance_cycle_event "
        f"WHERE site='{site}' AND cycle_id='{cycle}' ORDER BY revision",
    )


def carried(row):
    return all(
        row[k] is None
        for k in ("done_meter", "current_meter", "confirmed_meter", "confirmed_elapsed", "repair_id")
    ) and row["meter_review"]


def move(lab, source, target, equipment, code, at, status=200, names=("A", "B")):
    lab.clock(at)
    rid = book(lab, source, names[1], equipment)
    return decision(lab, target, rid, code=code, status=status)


def transfer(lab):
    a, b, tech = map(lab.login, ["A-M", "B-M", "A-NV03"])
    secret = "Bí mật nơi cũ " + secrets.token_hex(6)

    def create_at(manager, key, **values):
        body = {**CREATE, "reason": secret, **values}
        return lab.cycle(manager, body, key)["id"]

    ids = {
        "MONTHS": create_at(a, "m", system="MONTHS", months=3, hours=None, job="Chỉ tháng"),
        "HOURS": create_at(a, "h", system="HOURS", months=None, hours=250, job="Chỉ giờ"),
        "BOTH": create_at(a, "bt", system="BOTH", months=1, hours=100, job="Cả hai"),
    }
    lab.cycle(
        a,
        dict(command(ids["BOTH"], 1, "CONFIRM", currentMeter=170, elapsed=20), reason=secret),
        "confirm",
    )
    # A finished job leaves its ticket number in the source history.
    rid = lab.post(a, {**NEW, "description": "Việc tại nơi cũ"}, "plan")["id"]
    lab.call(f"repairs/{rid}/assign", a, {"version": 1, "assignee": "A-NV03"}, "plan-a")
    lab.cycle(a, dict(command(ids["BOTH"], 2, "LINK", repairId=rid), reason=secret), "link")
    lab.call(f"repairs/{rid}/close", tech, {"version": 2, "work": secret}, "plan-end")
    source_before = schedules(lab, "A", "001")
    history_before = {k: cycle_events(lab, "A", v) for k, v in ids.items()}

    # A failure while writing the schedules leaves the vehicle where it is.
    lab.sql(
        "ALTER TABLE maintenance_cycle_event ADD CONSTRAINT probe_arrival "
        "CHECK (action <> 'TRANSFER_IN') NOT VALID"
    )
    lab.clock(T + 10)
    request = book(lab, a, "B", "001")
    vehicles = lab.sql("SELECT json_agg(e ORDER BY site,id) FROM equipment e")
    assert decision(lab, b, request, code="B-001", status=500)["code"] == "INTERNAL"
    assert lab.sql("SELECT json_agg(e ORDER BY site,id) FROM equipment e") == vehicles
    assert lab.sql(f"SELECT status FROM life_request WHERE id='{request}'") == "PENDING"
    assert lab.sql("SELECT count(*) FROM maintenance_cycle WHERE site='B'") == "0"
    lab.sql("ALTER TABLE maintenance_cycle_event DROP CONSTRAINT probe_arrival")
    moved = decision(lab, b, request, code="B-001")["equipment"]

    arrived = schedules(lab, "B", moved)
    assert [x["system"] for x in arrived] == ["BOTH", "HOURS", "MONTHS"]
    for row, origin in zip(arrived, source_before, strict=True):
        for k in ("system", "kind", "job", "months", "hours", "completed"):
            assert row[k] == origin[k], (k, row, origin)
        assert carried(row) and row["revision"] == 1 and row["arrived_ms"] == T + 10
        assert row["id"] != origin["id"]
        (event,) = cycle_events(lab, "B", row["id"])
        assert (event["action"], event["actor"]) == ("TRANSFER_IN", "B-M")
        assert event["data"]["source"] == {
            "site": "A",
            "cycle": origin["id"],
            "revision": origin["revision"],
        }
    assert schedules(lab, "A", "001") == source_before
    assert {k: cycle_events(lab, "A", v) for k, v in ids.items()} == history_before
    seen = json.dumps(lab.v2("cycle", b), ensure_ascii=False)
    for hidden in (secret, rid, "A-M", "A-NV03"):
        assert hidden not in seen, hidden
    due = {x["system"]: x["due"] for x in lab.v2("cycle", b)["items"]}
    assert due["MONTHS"]["status"] == "NOT_DUE" and due["MONTHS"]["date"] == "2027-02-02"
    assert due["HOURS"]["status"] == "CONFIRM_HOURS" and due["HOURS"]["date"] is None
    assert due["BOTH"]["confirmHours"] and due["BOTH"]["date"] == "2027-01-02"

    old = {x["system"]: x for x in lab.v2("cycle", a)["items"]}
    assert all(
        x["active"] is False and x["due"] is None and x["lifecycle"] == "TRANSFERRED"
        for x in old.values()
    )
    assert old["BOTH"]["code"] == "001" and len(old["BOTH"]["history"]) == 4
    lab.cycle(a, command(ids["HOURS"], 1, "READ", currentMeter=5, changed=False), "late", 404)
    lab.cycle(a, {**CREATE, "system": "NEW"}, "late2", 404)
    print("S07a months, hours and both arrive; old site keeps history; failure rolls back", flush=True)

    # At the new site: a changed interval, confirmed hours and an extra schedule.
    by = {x["system"]: x["id"] for x in arrived}
    lab.cycle(b, command(by["HOURS"], 1, "ADJUST", months=6, hours=300), "b-adjust")
    lab.cycle(b, command(by["BOTH"], 1, "CONFIRM", currentMeter=900, elapsed=30), "b-confirm")
    extra = lab.cycle(b, {**CREATE, "equipment": moved, "system": "EXTRA"}, "b-new")["id"]
    # A schedule missing from the returning set, as when it predates this feature.
    gone = by["MONTHS"]
    lab.sql(
        f"DELETE FROM maintenance_cycle_event WHERE site='B' AND cycle_id='{gone}';"
        f"DELETE FROM maintenance_cycle WHERE site='B' AND id='{gone}'"
    )
    lab.sql(
        "UPDATE maintenance_cycle SET current_meter=170, completed_meter=110, confirmed_meter=170,"
        f"confirmed_elapsed=20, meter_review=false WHERE site='A' AND id='{ids['MONTHS']}'"
    )
    back = move(lab, b, a, moved, "001", T + 20, names=("B", "A"))["equipment"]
    assert back == "001"
    home = {x["system"]: x for x in schedules(lab, "A", "001")}
    assert sorted(home) == ["BOTH", "EXTRA", "HOURS", "MONTHS"]
    for name in ids:
        assert home[name]["id"] == ids[name] and carried(home[name]), home[name]
    assert home["HOURS"]["months"] == 6 and home["HOURS"]["hours"] == 300
    assert home["HOURS"]["revision"] == 2 and home["BOTH"]["revision"] == 5
    assert home["MONTHS"]["revision"] == 2 and home["MONTHS"]["job"] == "Chỉ tháng"
    assert home["MONTHS"]["months"] == 3
    assert cycle_events(lab, "A", ids["MONTHS"])[-1]["data"]["source"] == {"site": "B"}
    assert cycle_events(lab, "A", ids["HOURS"])[-1]["data"]["source"] == {
        "site": "B",
        "cycle": by["HOURS"],
        "revision": 2,
    }
    assert home["EXTRA"]["id"] != extra and home["EXTRA"]["revision"] == 1
    assert all(x["active"] is False for x in lab.v2("cycle", b)["items"])
    active = lab.v2("cycle", a)["items"]
    assert len(active) == 4 and all(x["active"] and x["due"] for x in active)
    # And out again: the same rows at B are updated, not duplicated.
    again = move(lab, a, b, "001", "B-001", T + 30)["equipment"]
    assert again == moved
    there = {x["system"]: x for x in schedules(lab, "B", moved)}
    assert sorted(there) == ["BOTH", "EXTRA", "HOURS", "MONTHS"]
    assert there["BOTH"]["id"] == by["BOTH"] and there["EXTRA"]["id"] == extra
    assert lab.sql("SELECT count(*) FROM maintenance_cycle") == "8"
    print("S07b A to B to A to B: rows updated in place, no duplicates", flush=True)

    # A vehicle without schedules moves as before; a retired one is never due.
    count = lab.sql("SELECT count(*) FROM maintenance_cycle")
    plain = move(lab, a, b, "XN-02", "B-002", T + 40)["equipment"]
    assert lab.sql("SELECT count(*) FROM maintenance_cycle") == count
    assert schedules(lab, "B", plain) == []
    lab.cycle(b, {**CREATE, "equipment": plain, "completed": "2026-01-01"}, "due")
    (item,) = [x for x in lab.v2("cycle", b)["items"] if x["equipment"] == plain]
    assert item["due"]["status"] == "DUE"
    lab.clock(T + 50)
    retire = book(lab, b, None, plain)
    decision(lab, b, retire)
    (item,) = [x for x in lab.v2("cycle", b)["items"] if x["equipment"] == plain]
    assert item["lifecycle"] == "RETIRED" and item["due"] is None and not item["active"]
    print("S07c no schedule moves; retired vehicle not due", flush=True)


def transfer_races(lab):
    a, b, tech = map(lab.login, ["A-M", "B-M", "A-NV03"])
    here, there = "001", next(
        x["id"] for x in lab.v2("life", b)["assets"] if x["code"] == "B-001"
    )
    outcomes = []
    for i in range(8):
        source, target = (b, a) if i % 2 == 0 else (a, b)
        vehicle = there if i % 2 == 0 else here
        code = "001" if i % 2 == 0 else "B-001"
        lab.clock(T + 100 + i)
        cycle = next(
            x for x in lab.v2("cycle", source)["items"] if x["equipment"] == vehicle and x["hours"]
        )
        request = book(lab, source, "A" if i % 2 == 0 else "B", vehicle)
        barrier = Barrier(5)

        def side(k):
            barrier.wait(10)
            if k == 4:
                return decision(lab, target, request, code=code)
            body = command(cycle["id"], cycle["revision"], "READ", currentMeter=k, changed=False)
            return lab.post(source, body, f"race{i}-{k}", (201, 404, 409), path="/v2/cycle")

        with ThreadPoolExecutor(5) as pool:
            results = list(pool.map(side, range(5)))
        outcomes.append(sum("revision" in r for r in results[:4]))
    assert max(outcomes) <= 1
    # Closing a linked job while the transfer is accepted: blocked, or moved with the new date.
    blocked = 0
    for i in range(6):
        # The vehicle is at B after the rounds above; linked jobs exist only while it is at A.
        at_a = i % 2 == 1
        source, target = (a, b) if at_a else (b, a)
        vehicle, code, name = (here, "B-001", "B") if at_a else (there, "001", "A")
        lab.clock(T + 200 + i * 10)
        rid = None
        if at_a:
            rid = lab.post(a, {**NEW, "description": f"Đua {i}"}, f"race-plan{i}")["id"]
            lab.call(f"repairs/{rid}/assign", a, {"version": 1, "assignee": "A-NV03"}, f"ra{i}")
            cycle = next(
                x for x in lab.v2("cycle", a)["items"] if x["equipment"] == here and x["hours"]
            )
            lab.cycle(a, command(cycle["id"], cycle["revision"], "LINK", repairId=rid), f"rl{i}")
        request = book(lab, source, name, vehicle)
        # Round 1 decides first, round 5 closes first, round 3 is an open race.
        turn = Event()

        def side(k):
            if k and not rid:
                return None
            if i == (1 if k else 5):
                assert turn.wait(30)
            try:
                if k:
                    return lab.call(
                        f"repairs/{rid}/close", tech, {"version": 2, "work": "Xong"}, f"re{i}"
                    )
                return decision(lab, target, request, code=code, status=(200, 409))
            finally:
                turn.set()

        accepted, _ = parallel(side)
        if "equipment" not in accepted:
            assert accepted["code"] == "OPEN_REPAIR", accepted
            blocked += 1
            decision(lab, target, request, code=code)
        if rid:
            # The job's completion date reaches the new site even when both ran together.
            moved_row = next(
                x for x in schedules(lab, "B", there) if x["system"] == cycle["system"]
            )
            done_at = lab.sql(f"SELECT completed::text FROM maintenance_cycle WHERE site='A' AND id='{cycle['id']}'")
            assert moved_row["completed"] == done_at
    assert lab.sql("SELECT count(*) FROM maintenance_cycle WHERE repair_id IS NOT NULL") == "0"
    errors = [x for x in lab.entries() if x["event"] == "error"]
    assert [x["sqlstate"] for x in errors] == ["23514"], errors
    assert 0 < blocked < 3, blocked
    print("S07d writes and closes against transfer: no deadlock; blocked", blocked, flush=True)


# ---------------------------------------------------------------- without and after install


def digest(lab, table, columns):
    return lab.sql(
        f"SELECT md5(coalesce(string_agg(q::text,'' ORDER BY q::text),'')) "
        f"FROM (SELECT {columns} FROM {table}) q"
    )


def install_later(lab):
    a, b, op, tech, admin = map(lab.login, ["A-M", "B-M", "A-NV01", "A-NV03", "A-D"])
    done = lab.ticket(op, "done")
    lab.assigned_to(a, done)
    lab.call(f"repairs/{done['id']}/close", tech, {"version": 2, "work": "Xong"}, "end")
    open_one = lab.ticket(op, "open")
    lab.assigned_to(a, open_one)
    lab.ticket(op, "fresh")
    lab.cycle(a, {**CREATE, "equipment": "XN-02"}, "old-cycle")
    x = "0" * 32
    reassign = {"version": 2, "assignee": "A-NV04", "reason": WHY}
    for path, token, body in [
        (f"/v2/repairs/{open_one['id']}/reassign", a, reassign),
        ("/v2/accounts/A-NV01/unlock", admin, {}),
        ("/v2/accounts/A-NV01/password", admin, {"password": x}),
    ]:
        status, value, _ = lab.http(path, token, body, "k")
        assert (status, value["code"]) == (404, "NOT_FOUND"), path
    assert "reassign" not in lab.v2("workshop", a)
    assert set(lab.v2("accounts", admin)) == {"items"}
    assert all(
        {"active", "lifecycle", "code"}.isdisjoint(x) for x in lab.v2("cycle", a)["items"]
    )
    move(lab, a, b, "XN-02", "B-002", T + 10)
    assert lab.sql("SELECT count(*) FROM maintenance_cycle WHERE site='B'") == "0"
    assert lab.v2("cycle", a)["items"][0]["due"]
    lab.clock(T)

    tables = {
        "repair": "site,id,equipment,reporter,assignee,description,state,version,opened_ms,work,closed_ms",
        "event": "site,repair_id,version,actor,action,occurred_ms,request_id",
        "request_result": "*",
        "account": "site,member,username,password_salt,password_hash",
        "identity_event": "*",
        "maintenance_cycle": "site,id,equipment,system,kind,job,months,hours,completed,revision",
        "maintenance_cycle_event": "*",
    }
    before = {t: digest(lab, t, c) for t, c in tables.items()}
    lab.stop("api")
    for name in NEW_FILES:
        lab.sql(sql_source(name))
    lab.start("api", B3_CLOCK="fixture")
    base["wait"](lambda: lab.health() == 200, 25)
    assert {t: digest(lab, t, c) for t, c in tables.items()} == before
    a, op, tech = map(lab.login, ["A-M", "A-NV01", "A-NV03"])
    replay = lab.call(f"repairs/{done['id']}/close", tech, {"version": 2, "work": "Xong"}, "end")
    assert replay == {"id": done["id"], "state": "CLOSED", "version": 3}
    assert lab.reassign(a, open_one["id"], 2, "A-NV04", "after")["version"] == 3
    fresh = lab.ticket(op, "newer")
    assert lab.assigned_to(a, fresh)["version"] == 2
    print("Compatibility: 404 and old answers before install; data kept after it", flush=True)


# ---------------------------------------------------------------- Chrome


def browser(lab):
    probe = DIST / "usable-probe.js"
    script = (HERE / "usable_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as f:
        f.write("export function runUsable(accounts){\n" + script + "\n}")
    try:
        lab.accounts["catalogJourney"] = "usable"
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        probe.unlink()


def web(lab):
    a, b, op = map(lab.login, ["A-M", "B-M", "A-NV01"])
    tickets = []
    for i in range(2):
        ticket = lab.ticket(op, f"web{i}", description=f"Việc cần đổi người {i + 1}")
        lab.assigned_to(a, ticket)
        tickets.append(ticket["id"])
    lab.cycle(a, {**CREATE, "equipment": "XN-02", "system": "Thủy lực"}, "web-cycle")
    move(lab, a, b, "XN-02", "B-002", T + 10)
    lab.clock(T)
    lab.accounts["reassignTickets"] = ",".join(tickets)
    lab.accounts["nextPassword"] = secrets.token_hex(10)
    try:
        browser(lab)
    finally:
        lab.accounts.pop("reassignTickets")
        fresh = lab.accounts.pop("nextPassword")
    first, second = tickets
    assert repair_row(lab, first) == {
        "state": "ASSIGNED",
        "version": 3,
        "assignee": "A-NV04",
        "reassignments": 1,
        "work": None,
    }
    assert [(x["actor"], x["assignee"]) for x in events(lab, second)[2:]] == [
        ("A-M", "A-NV04"),
        ("A-M", "A-NV03"),
    ]
    assert [
        x["action"]
        for x in rows(
            lab,
            "SELECT action FROM identity_event WHERE target='A-NV02' AND action<>'ACCOUNT_CREATE' "
            "ORDER BY action",
        )
    ] == ["ACCOUNT_LOCK", "ACCOUNT_PASSWORD", "ACCOUNT_UNLOCK"]
    assert lab.sql("SELECT active FROM member WHERE site='A' AND id='A-NV02'") == "t"
    assert fresh
    print("Chrome: reassign, stale, resend, unlock, reset, 429, moved schedules OK", flush=True)


class BeforeInstall(UsableLab):
    extras = ()


TRIALS = {
    "compat": [install_later],
    "intake": [stalled_bodies, every_body_route, time_limits, broken_transactions],
    "logs": [error_logs, outage],
    "login": [
        throttle_unit,
        guessing,
        server_errors_not_counted,
        block_times,
        queue_bound,
        one_name_flood,
        old_and_new_passwords,
        reset_races_login,
    ],
    "recovery": [recovery],
    "reassign": [reassignment, reassignment_races, reassignment_keeps_schedule],
    "transfer": [transfer, transfer_races],
    "web": [web],
}


def trial(mode, only=None):
    lab = BeforeInstall() if mode == "compat" else UsableLab()
    print("Run", b3["ID"], mode, flush=True)
    try:
        seed(lab, fixture=True)
        for step in TRIALS[mode]:
            if only is None or step.__name__ in only:
                step(lab)
        lab.sensitive_logs()
        print("Log check OK", flush=True)
    finally:
        lab.cleanup()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=list(TRIALS))
    parser.add_argument("--steps", help="comma separated step names within --only")
    args = parser.parse_args()
    if args.only:
        b3["build"]()
        if args.only == "web":
            build_flow()
            build_cycle()
        trial(args.only, args.steps and args.steps.split(","))
    else:
        for mode in TRIALS:
            subprocess.run(
                [sys.executable, "-B", HERE / "usable_lab.py", "--only", mode],
                check=True,
            )
