"""Synthetic B2 HTTP test fixture. No production authentication or public listener."""

import hashlib
import json
import re
import sqlite3
import time
import uuid
from collections import OrderedDict
from contextlib import closing, contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Lock, Thread
from urllib.parse import parse_qs, urlsplit

from backend.sample_png import (
    BODY_LIMIT,
    FILE_LIMIT,
    DecodedSizeExceeded,
    multipart_file,
    valid_png,
)

DAY_MS = 86_400_000


class Rejected(Exception):
    def __init__(self, status, code):
        self.status = status
        self.code = code


def require(ok, status=400, code="INVALID"):
    if not ok:
        raise Rejected(status, code)


def identifier(value):
    return isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9_-]{1,80}", value)


def valid_note(value):
    return isinstance(value, str) and value.strip() and len(value) <= 500


class CursorStore:
    """Bound outstanding page positions independently for each fixture session."""

    def __init__(self, capacity):
        if type(capacity) is not int or capacity < 1:
            raise ValueError("Invalid cursor capacity")
        self.capacity = capacity
        self.positions = OrderedDict()
        self.lock = Lock()

    def get(self, token):
        with self.lock:
            return self.positions.get(token)

    def issue(self, position):
        token = uuid.uuid4().hex
        with self.lock:
            if len(self.positions) >= self.capacity:
                self.positions.popitem(last=False)
            self.positions[token] = position
        return token


def page_start(query, cursors, scope):
    require(
        set(query) <= {"cursor", "limit"} and all(len(v) == 1 for v in query.values())
    )
    size = query.get("limit", ["25"])[0]
    require(re.fullmatch(r"[0-9]{1,3}", size))
    n = int(size)
    require(1 <= n <= 100)
    if "cursor" in query:
        stored = cursors.get(query["cursor"][0])
        require(stored and stored[0] == scope, 400, "CURSOR")
        return n, stored[1], stored[2]
    return n, None, None


def page(rows, n, cursors, scope, sort_field):
    # Remember the last visible sort key, never its changing row position.
    items = [dict(r) for r in rows[:n]]
    for item in items:
        item.pop("opened_ms", None)
    result = {"items": items}
    if len(rows) > n:
        last = rows[n - 1]
        result["nextCursor"] = cursors.issue((scope, last[sort_field], last["id"]))
    return result


def assigned(db, user, unit):
    site, actor, role = user
    if role == "OPERATOR":
        require(
            db.execute(
                "SELECT 1 FROM operator_equipment WHERE site=? AND actor=? AND equipment=?",
                (site, actor, unit),
            ).fetchone(),
            404,
            "NOT_FOUND",
        )


def read(db, user, path, query, cursors, session_id):
    site, actor, role = user
    scope = (session_id, user, path)
    if path == "/v1/session":
        require(not query)
        return {"site": site, "member": actor, "role": role}
    if path == "/v1/reports/summary":
        require(role == "MANAGER", 403, "ROLE")
        require(not query)
        return dict(
            db.execute(
                """SELECT count(*) FILTER(WHERE state!='CLOSED') AS open,
          count(*) FILTER(WHERE state='CLOSED') AS closed FROM repair WHERE site=?""",
                (site,),
            ).fetchone()
        )
    if path == "/v1/equipment":
        n, code, last_id = page_start(query, cursors, scope)
        rows = db.execute(
            """SELECT id,code,lifecycle FROM equipment WHERE site=?
          AND (?!='OPERATOR' OR EXISTS(SELECT 1 FROM operator_equipment a
          WHERE a.site=equipment.site AND a.actor=? AND a.equipment=equipment.id))
          AND (?!='TECH' OR EXISTS(SELECT 1 FROM repair r WHERE r.site=equipment.site
          AND r.equipment=equipment.id AND r.assignee=?))
          AND (? IS NULL OR (code,id) > (?,?))
          ORDER BY code,id LIMIT ?""",
            (site, role, actor, role, actor, code, code, last_id, n + 1),
        ).fetchall()
        return page(rows, n, cursors, scope, "code")
    m = re.fullmatch(r"/v1/equipment/([^/]+)/repairs", path)
    require(m, 404, "NOT_FOUND")
    unit = m[1]
    require(identifier(unit))
    assigned(db, user, unit)
    require(
        db.execute(
            "SELECT 1 FROM equipment WHERE site=? AND id=?", (site, unit)
        ).fetchone(),
        404,
        "NOT_FOUND",
    )
    n, opened, last_id = page_start(query, cursors, scope)
    rows = db.execute(
        """SELECT id,state,version,opened_ms FROM repair WHERE site=? AND equipment=?
       AND (?='MANAGER' OR (?='OPERATOR' AND reporter=?) OR (?='TECH' AND assignee=?))
       AND (? IS NULL OR opened_ms < ? OR (opened_ms = ? AND id > ?))
       ORDER BY opened_ms DESC,id LIMIT ?""",
        (
            site,
            unit,
            role,
            role,
            actor,
            role,
            actor,
            opened,
            opened,
            opened,
            last_id,
            n + 1,
        ),
    ).fetchall()
    return page(rows, n, cursors, scope, "opened_ms")


def check_retry(row, now):
    until = row["retry_until_ms"]
    require(until is None or now < until, 409, "RETRY_EXPIRED")


def stage_metadata(db, site, actor, key, data, now, until, content=None):
    require(
        set(data) == {"digest"}
        and isinstance(data["digest"], str)
        and re.fullmatch("[0-9a-f]{64}", data["digest"])
    )
    old = db.execute(
        """SELECT p.id,p.digest,p.retry_until_ms,b.content FROM photo_retry k JOIN photo p
      ON p.site=k.site AND p.id=k.photo_id AND p.owner=k.actor
      LEFT JOIN photo_blob b ON b.site=p.site AND b.photo_id=p.id
      WHERE k.site=? AND k.actor=? AND k.request_key=?""",
        (site, actor, key),
    ).fetchone()
    if old:
        require(old["digest"] == data["digest"], 409, "KEY_REUSED")
        require(old["content"] == content, 409, "PHOTO_UNAVAILABLE")
        check_retry(old, now)
        return 200, {"id": old["id"]}
    photo = uuid.uuid4().hex
    db.execute(
        "INSERT INTO photo VALUES (?,?,?,NULL,?,?)",
        (site, photo, actor, data["digest"], until),
    )
    db.execute("INSERT INTO photo_retry VALUES (?,?,?,?)", (site, actor, key, photo))
    if content is not None:
        db.execute("INSERT INTO photo_blob VALUES (?,?,?)", (site, photo, content))
    return 201, {"id": photo}


def write(db, user, path, key, data, now, retry_window_ms, *, binary=False):
    until = None if retry_window_ms is None else now + retry_window_ms
    site, actor, role = user
    require(identifier(key))
    if binary and path == "/v1/photos":
        require(role == "OPERATOR", 403, "ROLE")
        digest = hashlib.sha256(data).hexdigest()
        return stage_metadata(
            db, site, actor, key, {"digest": digest}, now, until, data
        )
    require(isinstance(data, dict))
    if path == "/v1/test/photo-metadata":
        require(not binary, 404, "NOT_FOUND")
        require(role == "OPERATOR", 403, "ROLE")
        return stage_metadata(db, site, actor, key, data, now, until)
    match = re.fullmatch(r"/v1/repairs/([^/]+)/(assign|close)", path)
    require(path == "/v1/repairs" or match, 404, "NOT_FOUND")
    action = match[2] if match else "report"
    require(
        role == {"report": "OPERATOR", "assign": "MANAGER", "close": "TECH"}[action],
        403,
        "ROLE",
    )
    if match:
        rid = match[1]
        require(identifier(rid))
        current = db.execute(
            "SELECT * FROM repair WHERE site=? AND id=?", (site, rid)
        ).fetchone()
        require(current, 404, "NOT_FOUND")
        if action == "close":
            require(current["assignee"] == actor, 403, "ASSIGNEE")
    else:
        require(
            set(data) <= {"equipmentId", "description", "attachmentIds"}
            and identifier(data.get("equipmentId"))
            and valid_note(data.get("description"))
        )
        unit = data["equipmentId"]
        assigned(db, user, unit)
        require(
            db.execute(
                "SELECT 1 FROM equipment WHERE site=? AND id=? AND lifecycle='ACTIVE'",
                (site, unit),
            ).fetchone(),
            404,
            "NOT_FOUND",
        )
    fingerprint = hashlib.sha256(
        json.dumps([path, data], sort_keys=True).encode()
    ).hexdigest()
    prior = db.execute(
        """SELECT fingerprint,response,retry_until_ms FROM request_result
       WHERE site=? AND actor=? AND operation=? AND request_key=?""",
        (site, actor, action, key),
    ).fetchone()
    if prior:
        require(prior["fingerprint"] == fingerprint, 409, "KEY_REUSED")
        check_retry(prior, now)
        return 200, json.loads(prior["response"])
    if action == "report":
        photos = data.get("attachmentIds", [])
        require(
            isinstance(photos, list)
            and len(photos) <= 5
            and all(map(identifier, photos))
            and len(set(photos)) == len(photos)
        )
        rid = uuid.uuid4().hex
        db.execute(
            """INSERT INTO repair VALUES (?,?,?,?,NULL,?,'REPORTED',1,?,NULL,NULL)""",
            (site, rid, unit, actor, data["description"], now),
        )
        for photo in photos:
            if binary:
                blob = db.execute(
                    """SELECT p.digest,b.content FROM photo p JOIN photo_blob b
                    ON b.site=p.site AND b.photo_id=p.id
                    WHERE p.site=? AND p.id=? AND p.owner=?""",
                    (site, photo, actor),
                ).fetchone()
                require(
                    blob
                    and hashlib.sha256(blob["content"]).hexdigest() == blob["digest"],
                    409,
                    "PHOTO_UNAVAILABLE",
                )
            count = db.execute(
                """UPDATE photo SET repair_id=? WHERE site=? AND id=?
               AND owner=? AND repair_id IS NULL
               AND (retry_until_ms IS NULL OR retry_until_ms>?)""",
                (rid, site, photo, actor, now),
            ).rowcount
            require(count == 1, 409, "PHOTO_UNAVAILABLE")
    else:
        field = "assignee" if action == "assign" else "work"
        require(
            set(data) == {"version", field}
            and type(data["version"]) is int
            and data["version"] >= 1
        )
        require(data["version"] == current["version"], 409, "STALE")
        if action == "assign":
            require(identifier(data[field]))
            require(current["state"] == "REPORTED", 409, "STATE")
            require(
                db.execute(
                    "SELECT 1 FROM member WHERE site=? AND id=? AND active=1 AND role='TECH'",
                    (site, data[field]),
                ).fetchone(),
                404,
                "TECH",
            )
            db.execute(
                "UPDATE repair SET assignee=?,state='ASSIGNED',version=version+1 WHERE site=? AND id=?",
                (data[field], site, rid),
            )
        else:
            require(valid_note(data[field]))
            require(current["state"] == "ASSIGNED", 409, "STATE")
            db.execute(
                "UPDATE repair SET work=?,closed_ms=?,state='CLOSED',version=version+1 WHERE site=? AND id=?",
                (data[field], now, site, rid),
            )
    result = dict(
        db.execute(
            "SELECT id,state,version FROM repair WHERE site=? AND id=?", (site, rid)
        ).fetchone()
    )
    db.execute(
        "INSERT INTO event VALUES (?,?,?,?,?,?)",
        (site, rid, result["version"], actor, action.upper(), now),
    )
    db.execute(
        "INSERT INTO request_result VALUES (?,?,?,?,?,?,?,?,?)",
        (
            site,
            actor,
            action,
            key,
            fingerprint,
            rid,
            result["version"],
            json.dumps(result),
            until,
        ),
    )
    return (201 if action == "report" else 200), result


@contextmanager
def fixture(
    database,
    sessions,
    *,
    retry_window_ms=DAY_MS,
    clock_ms=None,
    cursor_capacity=128,
    binary=False,
):
    if retry_window_ms is not None and (
        type(retry_window_ms) is not int or not 0 < retry_window_ms < 2**62
    ):
        raise ValueError("Invalid retry window")
    cursors = {token: CursorStore(cursor_capacity) for token in sessions}

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def execute(self):
            session = sessions.get(self.headers.get("Authorization"))
            require(session, 401, "SESSION")
            site, actor = session
            url = urlsplit(self.path)
            with closing(sqlite3.connect(database)) as db, db:
                db.row_factory = sqlite3.Row
                db.execute("PRAGMA foreign_keys=ON")
                db.execute("BEGIN IMMEDIATE" if self.command == "POST" else "BEGIN")
                row = db.execute(
                    "SELECT role FROM member WHERE site=? AND id=? AND active=1",
                    (site, actor),
                ).fetchone()
                require(row, 401, "INACTIVE")
                user = (site, actor, row[0])
                if self.command == "GET":
                    return 200, read(
                        db,
                        user,
                        url.path,
                        parse_qs(url.query, keep_blank_values=True),
                        cursors[self.headers["Authorization"]],
                        self.headers["Authorization"],
                    )
                require(not url.query)
                require(len(self.headers.get_all("Idempotency-Key", [])) == 1)
                length = int(self.headers.get("Content-Length", "0"))
                if binary and url.path == "/v1/photos":
                    require(user[2] == "OPERATOR", 403, "ROLE")
                    require(
                        self.headers.get_content_type() == "multipart/form-data",
                        415,
                        "TYPE",
                    )
                    require(length > 0)
                    require(length <= BODY_LIMIT, 413, "SIZE")
                    raw = self.rfile.read(length)
                    require(len(raw) == length)
                    mime, data = multipart_file(self.headers.get_boundary(), raw)
                    require(len(data) <= FILE_LIMIT, 413, "SIZE")
                    try:
                        require(mime == "image/png" and valid_png(data), 415, "TYPE")
                    except DecodedSizeExceeded as exc:
                        raise Rejected(413, "SIZE") from exc
                else:
                    require(
                        self.headers.get_content_type() == "application/json",
                        415,
                        "TYPE",
                    )
                    require(0 < length <= 16384, 413, "SIZE")
                    data = json.loads(self.rfile.read(length))
                now = time.time_ns() // 1000000 if clock_ms is None else clock_ms()
                # Leave room for the window when adding two signed SQLite integers.
                require(type(now) is int and 0 <= now < 2**62)
                return write(
                    db,
                    user,
                    url.path,
                    self.headers.get("Idempotency-Key"),
                    data,
                    now,
                    retry_window_ms,
                    binary=binary,
                )

        def do_GET(self):
            try:
                status, body = self.execute()
            except (Rejected, ValueError, sqlite3.IntegrityError) as e:
                status, code = (
                    (e.status, e.code) if isinstance(e, Rejected) else (400, "INVALID")
                )
                body = {"code": code, "message": code, "requestId": uuid.uuid4().hex}
            payload = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        do_POST = do_GET

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = Thread(target=server.serve_forever, kwargs={"poll_interval": 0.05})
        thread.start()
        try:
            yield server.server_port
        finally:
            server.shutdown()
            thread.join()
