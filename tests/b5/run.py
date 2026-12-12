"""Finite local identity integration. Run from V2 root with python -B tests/b5/run.py."""

import argparse
import json
import os
import runpy
import secrets
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from threading import Barrier, Thread

HERE = Path(__file__).resolve().parent
b3 = runpy.run_path(str(HERE.parent / "b3" / "run.py"))
APP = b3["APP"]
H = b3["HISTORY"]
REPORT = b3["REPORT"]
DAY = b3["DAY"]
T = b3["T0"]
wait = b3["eventually"]
SEED = [s + "-" + suffix for s in "AB" for suffix in ("O", "T", "M", "D", "O2", "T2")]
ROLES = {"O": "OPERATOR", "T": "TECH", "M": "MANAGER", "D": "ACCOUNT_ADMIN"}


class Trial(b3["Lab"]):
    def __init__(self, name):
        super().__init__(name)
        self.accounts = {
            x: secrets.token_hex(16) + "Z!9" for x in SEED + ["A-N", "B-N"]
        }
        self.tokens = set()

    def env(self):
        return {k: v for k, v in super().env().items() if not k.startswith("B5_")}

    def identity(self, seed=True, fixture=True):
        self.cfg["B3_SESSION_MODE"] = "identity"
        args = {}
        if seed:
            args["B5_SEED_PASSWORD"] = json.dumps({k: self.accounts[k] for k in SEED})
        if fixture:
            args["B3_CLOCK"] = "fixture"
        self.start("api", **args)
        self.start("worker")
        wait(lambda: self.health() == 200, 25)

    def v2(self, path, token=None, body=None, status=200):
        headers = {}
        if token:
            headers["Authorization"] = "Bearer " + token
        if body is not None:
            headers["Content-Type"] = "application/json"
        with closing(HTTPConnection("127.0.0.1", self.port, timeout=10)) as c:
            c.request(
                "POST" if body is not None else "GET",
                "/v2/" + path,
                json.dumps(body) if body is not None else None,
                headers,
            )
            res = c.getresponse()
            raw = res.read()
            assert res.getheader("X-Request-Id"), (path, res.status)
            result = json.loads(raw)
            expected = status if isinstance(status, tuple) else (status,)
            assert res.status in expected, (
                path,
                res.status,
                expected,
                result.get("code"),
            )
            if res.status >= 400:
                assert result["code"]
            return result

    def login(self, user, username=None, status=200):
        r = self.v2(
            "login",
            body={
                "site": user[0],
                "username": username or user,
                "password": self.accounts[user],
            },
            status=status,
        )
        if status != 200:
            return None
        tok = r["token"]
        assert tok not in self.tokens and len(tok) >= 32
        self.tokens.add(tok)
        return tok

    def deny(self, tok):
        self.v2("session", tok, status=401)
        self.call("session", tok, status=401)
        self.call("repairs", tok, REPORT, "inactive", 401)

    def sensitive_logs(self):
        for p in self.home.glob("*.log"):
            s = p.read_text(encoding="utf8")
            assert not any(
                x in s for x in [self.password, *self.tokens, *self.accounts.values()]
            ), p.name


def matrix(lab, site):
    members = [site + "-" + k for k in ROLES]
    other = "B" if site == "A" else "A"
    o, t, m, d = tokens = [lab.login(x) for x in members]
    call = lab.call
    for user, tok in zip(members, tokens, strict=True):
        who = {"site": site, "member": user, "role": ROLES[user[-1]]}
        assert lab.v2("session", tok) == who
        if tok == d:
            call("session", tok, status=403)
        else:
            assert call("session", tok) == who
    assert call("equipment", t)["items"] == []
    assert call(H, t)["items"] == []
    before = lab.snapshot()
    for tok in (m, t, d):
        call("photos", tok, b3["png"](), "p", 403)
        call("repairs", tok, REPORT, "r", 403)
    call("equipment", d, status=403)
    call(H, d, status=403)
    for tok in (o, t, d):
        call("reports/summary", tok, status=403)
    assert lab.snapshot() == before
    photo = call("photos", o, b3["png"](), "p", 201)["id"]
    body = dict(REPORT, attachmentIds=[photo])
    foreign = lab.login(other + "-O")
    assert call("repairs", foreign, body, "foreign", 409)["code"] == "PHOTO_UNAVAILABLE"
    ticket = call("repairs", o, body, "r", 201)
    wait(
        lambda: (
            lab.sql(
                "select count(*) from jobs where result='MATCH' and site='" + site + "'"
            )
            == "1"
        )
    )
    path = "repairs/" + ticket["id"]
    assign = path + "/assign"
    close = path + "/close"
    target = {"assignee": site + "-T", "version": 1}
    work = {"version": 2, "work": "Done"}
    before = lab.snapshot()
    for tok in (o, t, d):
        call(assign, tok, target, "assign", 403)
    for tok in (o, m, d):
        call(close, tok, work, "close", 403)
    for n in (1, 2):
        assert (
            call(close, t, dict(work, version=1), f"early{n}", 403)["code"]
            == "ASSIGNEE"
        )
    call(assign, lab.login(other + "-M"), target, "cross", 404)
    call(assign, m, dict(target, assignee=other + "-T"), "other", 404)
    # Toggle only the isolated employee fixture, without locking its account.
    tech = site + "-T2"
    lab.sql(f"update employee set active=false where site='{site}' and id='E-{tech}'")
    call(assign, m, dict(target, assignee=tech), "inactive", 404)
    lab.sql(f"update employee set active=true where site='{site}' and id='E-{tech}'")
    assert lab.snapshot() == before
    assert call(assign, m, target, "assign")["version"] == 2
    t2 = lab.login(tech)
    assert call(close, t2, work, "wrong-tech", 403)["code"] == "ASSIGNEE"
    assert call(H, t2)["items"] == []
    lab.v2("accounts/" + tech + "/lock", d, {})
    lab.deny(t2)
    for tok in (o, m, t):
        assert [x["id"] for x in call("equipment", tok)["items"]] == ["X"]
    parallel = lab.login(site + "-T")
    barrier = Barrier(2)

    def finish(pair):
        index, tok = pair
        barrier.wait(5)
        return call(close, tok, work, f"end{index}", (200, 409))

    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(finish, enumerate([t, parallel])))
    assert sorted(x.get("code", x.get("state")) for x in results) == ["CLOSED", "STALE"]
    closed = dict(ticket, state="CLOSED", version=3)
    for tok in (o, m, t):
        assert call(H, tok)["items"] == [closed]
    assert call("reports/summary", m) == {"open": 0, "closed": 1}
    assert (
        lab.sql(f"select count(*) from event where site='{site}' and action='CLOSE'")
        == "1"
    )
    assert call("repairs", o, body, "r") == ticket
    print(
        "I04 I06 I10",
        site,
        "32 cells + session compatibility; 403/403 then 200/409",
        flush=True,
    )
    return o, t, m, d


def sessions(lab, o):
    lab.call("repairs", o, REPORT, "page2", 201)
    d2 = lab.login("A-O")
    page = lab.call(H + "?limit=1", o)
    url = H + "?cursor=" + page["nextCursor"]
    assert len(lab.call(url, o)["items"]) == 1
    assert lab.call(url, d2, status=400)["code"] == "CURSOR"
    own = H + "?cursor=" + lab.call(H + "?limit=1", d2)["nextCursor"]
    lab.v2("logout", o, {})
    lab.deny(o)
    assert lab.call("session", d2)["member"] == "A-O"
    assert len(lab.call(own, d2)["items"]) == 1
    lab.call(url, o, status=401)
    d3 = lab.login("A-O")
    lab.v2("logout-all", d2, {})
    lab.call(own, d2, status=401)
    lab.deny(d2)
    lab.deny(d3)
    for tok in ("A-O", "invalid"):
        lab.deny(tok)
    lab.v2("session", status=401)
    with closing(HTTPConnection("127.0.0.1", lab.port, timeout=8)) as c:
        c.request("GET", "/v1/session")
        assert c.getresponse().status == 401
    pair = [lab.login("A-O") for _ in range(2)]
    lab.clock(T + 8 * 3600000 - 1)
    for tok in pair:
        lab.v2("session", tok)
    for i, tok in enumerate(pair):
        lab.call("repairs", tok, REPORT, f"edge{i}", 201)
    for offset in (0, 1):
        lab.clock(T + 8 * 3600000 + offset)
        for tok in pair:
            lab.deny(tok)
    print("I02 I03 two clients, isolated cursors and expiry -1/0/+1 ms OK", flush=True)


def accounts(lab, d):
    api = lab.v2
    n = "A-N"
    form = {"employee": "E-A-N", "username": "sample-n", "password": lab.accounts[n]}
    lab.login(n, "sample-n", 401)
    for user in ["A-M", "A-T", "A-O"]:
        api("accounts", lab.login(user), status=403)
    api("accounts", d, dict(form, role="MANAGER"), 400)
    api("accounts", d, dict(form, employee="E-B-N"), 404)
    api("accounts/A-D/lock", d, {}, (403, 404))
    api("accounts/B-O/lock", d, {}, 404)
    assert api("accounts", d, form, 201)["member"] == n
    api("accounts", d, dict(form, username="again"), 409)
    one = lab.login(n, "sample-n")
    assert api("session", one)["role"] == "OPERATOR"
    rows = api("accounts", d)["items"]
    assert len([x for x in rows if x["member"] == n]) == 1
    assert all(
        x["employee"].startswith("E-A-") and not any("password" in k.lower() for k in x)
        for x in rows
    )
    for tok in (d, one):
        api("grants", tok, status=403)
    manager = lab.login("A-M")
    api(
        "grants",
        manager,
        {
            "member": n,
            "equipment": "X",
            "startMs": T,
            "endMs": T + DAY,
            "reason": "Trial",
        },
        201,
    )
    item = lab.call("repairs", one, REPORT, "new", 201)
    api("accounts/A-N/rename", d, {"username": "renamed-n"})
    lab.login(n, "sample-n", 401)
    renamed = lab.login(n, "renamed-n")
    assert lab.call(H, renamed)["items"] == [item]
    second = lab.login(n, "renamed-n")
    api("accounts/A-N/lock", d, {})
    for tok in (renamed, second):
        lab.deny(tok)
    lab.login(n, "renamed-n", 401)
    assert (
        lab.sql(
            "select count(*) from identity_event where site='A' and actor='A-D' and action in ('ACCOUNT_CREATE','ACCOUNT_RENAME','ACCOUNT_LOCK') and target='A-N'"
        )
        == "3"
    )
    print("I01 I09 provision, rename, retain history, lock all OK", flush=True)


def grants(lab):
    # Fixed time, in milliseconds. E is a new baseline after the session tests.
    E = T + DAY
    lab.clock(E)
    api = lab.v2
    m = lab.login("A-M")
    u = lab.login("A-O2")
    d = lab.login("A-D")
    grant = {
        "member": "A-O2",
        "equipment": "X",
        "startMs": E + 1000,
        "endMs": E + 5000,
        "reason": "Shift",
    }
    for bad in [
        {"reason": " "},
        {"startMs": E + 5000},
        {"endMs": E},
        {"equipment": "Y"},
        {"member": "B-O"},
        {"member": "A-D"},
        {"member": "A-N"},
    ]:
        api("grants", m, grant | bad, (400, 403, 404, 409))
    for field in ("reason", "startMs", "endMs"):
        api("grants", m, {k: v for k, v in grant.items() if k != field}, 400)
    for tok in (d, u):
        api("grants", tok, grant, 403)
    assert not [x for x in api("grants", m)["items"] if x["member"] == "A-O2"]

    def visible(who):
        return bool(lab.call("equipment", who)["items"])

    assert not visible(u)
    api("grants", m, grant, 201)
    lab.clock(E + 999)
    assert not visible(u)
    lab.call("repairs", u, REPORT, "shift", 404)
    lab.clock(E + 1000)
    assert visible(u)
    lab.call("repairs", u, REPORT, "first", 201)
    lab.clock(E + 4999)
    assert visible(u)
    item = lab.call("repairs", u, REPORT, "shift", 201)
    lab.call(
        f"repairs/{item['id']}/close", u, {"version": 1, "work": "Done"}, "temp", 403
    )
    page = lab.call(H + "?limit=1", u)
    assert page["items"] == [item]
    assert lab.call("repairs", u, REPORT, "shift") == item
    assert not any(
        x["id"] == item["id"] for x in lab.call(H, lab.login("A-O"))["items"]
    )
    before = lab.snapshot()
    for delta in (5000, 5001):
        lab.clock(E + delta)
        assert not visible(u)
        lab.call(H + "?cursor=" + page["nextCursor"], u, status=404)
        lab.call("repairs", u, REPORT, "shift", 404)
    assert before == lab.snapshot()
    assert item in lab.call(H, m)["items"]
    early = grant | {"startMs": E + 6000, "endMs": E + 10000}
    gid = api("grants", m, early, 201)["id"]
    route = "grants/" + gid + "/revoke"
    lab.clock(E + 6999)
    assert visible(u)
    api(route, lab.login("B-M"), {}, 404)
    lab.clock(E + 7000)
    api(route, m, {})
    assert not visible(u)
    assert [x["revokedMs"] for x in api("grants", m)["items"] if x["id"] == gid] == [
        E + 7000
    ]
    o = lab.login("A-O")
    reg = api("grants", m, dict(early, member="A-O"), 201)["id"]
    live = lab.call("repairs", o, REPORT, "permanent", 201)
    api("grants/" + reg + "/revoke", m, {})
    assert visible(o)
    api("grants", m, dict(early, member="A-O", startMs=E + 8000), 201)
    lab.clock(E + 9999)
    permanent = lab.call("repairs", o, REPORT, "natural", 201)
    lab.clock(E + 10000)
    assert lab.call("repairs", o, REPORT, "natural") == permanent
    assert visible(o) and lab.call("repairs", o, REPORT, "permanent") == live
    assert (
        lab.sql(
            "select count(*) from identity_event where site='A' and actor='A-M' and action='GRANT_REVOKE'"
        )
        == "2"
    )
    lab.clock(E + 7000 + DAY)
    new = lab.login("A-O")
    assert lab.call("repairs", new, REPORT, "permanent", 409)["code"] == "RETRY_EXPIRED"
    others = [lab.login("A-O2") for _ in range(2)]
    lab.sql("update employee set active=false where site='A' and id='E-A-O2'")
    for other in others:
        lab.deny(other)
    lab.login("A-O2", status=401)
    lab.sql("update employee set active=true where site='A' and id='E-A-O2'")
    for other in others:
        lab.deny(other)
    lab.v2("session", lab.login("A-O2"))
    print("I03 I05 I07 I08 G01-G09 boundaries, history and retry OK", flush=True)


def browser(lab):
    # The probe HTML contains no passwords. Release once, only to this origin.
    origin = f"http://127.0.0.1:{lab.port}"
    probe = APP / "web-dist" / ("probe-" + secrets.token_hex(12) + ".html")

    class Once(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            if (
                self.headers.get("Origin") != origin
                or self.path != "/" + probe.stem
                or self.server.done
            ):
                self.send_error(403)
                return
            self.server.done = True
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Access-Control-Allow-Origin", origin)
            self.end_headers()
            self.wfile.write(json.dumps(lab.accounts).encode())

    with HTTPServer(("127.0.0.1", 0), Once) as http:
        http.done = False
        script = (HERE / "journey.js").read_text(encoding="utf-8-sig")
        url = f"http://127.0.0.1:{http.server_port}/{probe.stem}"
        with probe.open("x", encoding="utf8") as out:
            out.write(
                "<body><script type=module>const accounts=await (await fetch('"
                + url
                + "')).json();\n"
                + script
                + "</script>"
            )
        thread = Thread(target=http.serve_forever, daemon=True)
        thread.start()
        try:
            dom = b3["run"](
                b3["CHROME"],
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
                "--virtual-time-budget=75000",
                "--dump-dom",
                origin + "/" + probe.name,
                timeout=90,
            )
            assert http.done
            if b'data-verdict="PASS"' not in dom:
                tag = (
                    dom.split(b"<body")[-1]
                    .split(b">")[0][:300]
                    .decode(errors="replace")
                )
                for value in lab.accounts.values():
                    tag = tag.replace(value, "***")
                raise AssertionError("Journey failed: " + tag)
        finally:
            http.shutdown()
            thread.join()
            probe.unlink()
    print("Chrome journey PASS", lab.counts(), flush=True)


def migration(lab):
    # Preserve an actual B3 history entry, prior request, attached PNG and job.
    lab.boot()
    photo = lab.call("photos", "A-O", b3["png"](), "old-image", 201)
    item = lab.call(
        "repairs", "A-O", dict(REPORT, attachmentIds=[photo["id"]]), "old-report", 201
    )
    wait(lambda: lab.sql("select count(*) from jobs where result='MATCH'") == "1")
    lab.shutdown()
    before = lab.snapshot()
    lab.sql((APP / "b5.sql").read_text(encoding="utf-8-sig"))
    lab.identity()
    assert before == lab.snapshot()
    user = lab.login("A-O")
    assert lab.call(H, user)["items"] == [item]
    try:
        lab.sql((APP / "b5_rollback.sql").read_text(encoding="utf-8-sig"))
    except RuntimeError as e:
        assert "B5_DOWNGRADE_INCOMPATIBLE" in str(e)
    else:
        raise AssertionError("Expected refusal with existing accounts")
    assert lab.call(H, user)["items"] == [item]
    lab.shutdown()
    # The old mode must never authenticate seeded users after migration.
    r = subprocess.run(
        ["node", APP / "dist/main.js", "api"],
        env=lab.env() | {"B3_SESSION_MODE": "synthetic"},
        capture_output=True,
        timeout=8,
        check=False,
    )
    assert r.returncode != 0
    lab.identity(seed=False)
    assert lab.call(H, lab.login("A-O"))["items"] == [item]
    assert before == lab.snapshot()
    print("Migration and restart preserve business data; old mode refused", flush=True)


def run_trial(mode):
    lab = Trial("test")
    print("Run", b3["ID"], mode, flush=True)
    try:
        lab.setup()
        if mode == "migration":
            migration(lab)
        else:
            lab.sql((APP / "b5.sql").read_text(encoding="utf-8-sig"))
            lab.identity(fixture=mode == "api")
            if mode == "api":
                o, _, _, d = matrix(lab, "A")
                matrix(lab, "B")
                accounts(lab, d)
                sessions(lab, o)
                grants(lab)
            elif mode == "web":
                browser(lab)
            elif mode == "serve":
                print(f"http://127.0.0.1:{lab.port}/identity.html", flush=True)
                # Display generated test credentials only for explicit local interactive use.
                if not os.isatty(1):
                    raise RuntimeError("Use an interactive terminal for --serve")
                for name in SEED:
                    print(name, lab.accounts[name])
                try:
                    while True:
                        time.sleep(1)
                except KeyboardInterrupt:
                    pass
        lab.sensitive_logs()
        print("Log check OK", flush=True)
    finally:
        lab.cleanup()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=["api", "web", "migration"])
    parser.add_argument("--serve", action="store_true")
    options = parser.parse_args()
    b3["build"]()
    if options.serve:
        run_trial("serve")
    elif options.only:
        run_trial(options.only)
    else:
        # Separate processes ensure distinct database, project, files and browser profile.
        import sys

        for trial in ["migration", "api", "web"]:
            subprocess.run(
                [sys.executable, "-B", HERE / "run.py", "--only", trial], check=True
            )
