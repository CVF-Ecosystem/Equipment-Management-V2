"""Loopback tests. All image bytes originate here, never from user files."""

import hashlib
import json
import socket
import sqlite3
import struct
import unittest
import zlib
from contextlib import closing
from http.client import HTTPConnection

import test_b2
from jsonschema import Draft202012Validator

from backend.local_contract import fixture

DAY = 86_400_000


def png(seed=1, size=None, *, width=2, height=2):
    def chunk(kind, payload):
        return (
            struct.pack(">I", len(payload))
            + kind
            + payload
            + struct.pack(">I", zlib.crc32(kind + payload))
        )

    head = b"\x89PNG\r\n\x1a\n" + chunk(
        b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    )
    data = chunk(
        b"IDAT", zlib.compress((b"\0" + bytes([seed, 127, 255]) * width) * height)
    ) + chunk(b"IEND", b"")
    if size:
        head += chunk(b"tEXt", b"Sample\0" + b"x" * (size - len(head) - len(data) - 19))
        assert len(head + data) == size
    return head + data


def form(data, name="file", mime="image/png", filename="sample.png"):
    return (
        f'--boundary\r\nContent-Disposition: form-data; name="{name}"; filename="{filename}"\r\nContent-Type: {mime}\r\n\r\n'.encode()
        + data
        + b"\r\n--boundary--\r\n"
    )


class Photos(unittest.TestCase):
    def setUp(self):
        self.t = test_b2.Contract()
        self.addCleanup(self.t.doCleanups)
        self.t.setUp()
        self.path = self.t.path
        self.now = 1_800_000_000_000
        self.t.sessions.update({"Bearer P": ("A", "P"), "Bearer Q": ("B", "Q")})
        with closing(sqlite3.connect(self.path)) as db:
            db.executescript("""
            INSERT INTO member VALUES ('A','P','6','OPERATOR',1),('B','Q','7','OPERATOR',1);
            INSERT INTO operator_equipment VALUES ('A','P','X'),('B','Q','Z');
            """)

    def server(self, path=None):
        return fixture(
            path or self.path, self.t.sessions, binary=True, clock_ms=lambda: self.now
        )

    def upload(self, raw, status, key="k", actor="O", interrupt=False):
        with closing(HTTPConnection("127.0.0.1", self.t.port, timeout=5)) as con:
            headers = {
                "Authorization": "Bearer " + actor,
                "Content-Type": "multipart/form-data; boundary=boundary",
                "Idempotency-Key": key,
            }
            if interrupt:
                headers["Content-Length"] = str(len(raw) + 8)
            con.request("POST", "/v1/photos", raw, headers)
            if interrupt:
                con.sock.shutdown(socket.SHUT_WR)
            response = con.getresponse()
            body = json.loads(response.read())
            self.assertEqual(response.status, status, body)
            schema = test_b2.API["paths"]["/photos"]["post"]["responses"][str(status)][
                "content"
            ]["application/json"]["schema"]
            Draft202012Validator(
                {"components": test_b2.API["components"], **schema}
            ).validate(body)
            return body

    def test_metadata_cannot_substitute_for_a_file(self):
        data = png()
        with fixture(self.path, self.t.sessions) as self.t.port:
            meta = self.t.call(
                "O",
                "test/photo-metadata",
                201,
                {"digest": hashlib.sha256(data).hexdigest()},
                "k",
            )
        with self.server() as self.t.port:
            self.upload(form(data), 409)
            self.t.call(
                "O",
                "repairs",
                409,
                dict(self.t.body, attachmentIds=[meta["id"]]),
                "create",
            )
            self.assertEqual(self.t.call("M", "reports/summary", 200)["open"], 0)

    def test_empty_body_and_decoded_limit(self):
        with self.server() as self.t.port:
            self.upload(b"", 400)
            oversized = form(png(width=512, height=200))
            self.assertLess(len(oversized), 65536)
            self.assertEqual(self.upload(oversized, 413)["code"], "SIZE")
            # 1024 bytes per scanline including the filter byte.
            self.upload(form(png(width=341, height=257)), 413)
            self.upload(form(png(width=341, height=256)), 201)
            with closing(sqlite3.connect(self.path)) as db:
                for table in ("photo", "photo_retry", "photo_blob"):
                    self.assertEqual(
                        db.execute(f"SELECT count(*) FROM {table}").fetchone(), (1,)
                    )

    def test_invalid_and_interrupted(self):
        raw = form(png())
        with self.server() as self.t.port:
            self.upload(raw, 401, actor="unknown")
            self.upload(raw, 403, actor="M")
            for invalid in (
                form(b""),
                form(png(), name="wrong"),
                raw[:-6],
                raw.split(b"--boundary--")[0] + raw,
            ):
                self.upload(invalid, 400)
            self.upload(raw, 400, interrupt=True)
            self.upload(form(b"not PNG"), 415)
            self.upload(form(png()[:-1] + b"!"), 415)
            self.upload(form(png(), mime="image/jpeg"), 415)
            self.upload(form(png(size=65537)), 413)
            with closing(sqlite3.connect(self.path)) as db:
                for table in ("photo", "photo_retry", "photo_blob"):
                    self.assertEqual(
                        db.execute(f"SELECT count(*) FROM {table}").fetchone(), (0,)
                    )
            self.upload(form(png(size=65535)), 201)
            self.upload(form(png(size=65536)), 201, "limit")

    def test_replay_ownership_and_restore(self):
        raw = png()
        with self.server() as self.t.port:
            img = self.upload(form(raw), 201)
            self.assertEqual(self.upload(form(raw, filename="other.png"), 200), img)
            self.assertEqual(self.upload(form(png(2)), 409)["code"], "KEY_REUSED")
            for actor, unit in (("P", "X"), ("Q", "Z")):
                body = dict(self.t.body, equipmentId=unit, attachmentIds=[img["id"]])
                self.t.call(actor, "repairs", 409, body, "foreign")
            self.t.call("O", "test/photo-metadata", 404, {"digest": "a" * 64}, "meta")
            ids = [img["id"]] + [
                self.upload(form(png(i)), 201, str(i))["id"] for i in range(2, 7)
            ]
            self.t.call(
                "O", "repairs", 400, dict(self.t.body, attachmentIds=ids), "report"
            )
            self.now += 100
            body = dict(self.t.body, attachmentIds=ids[:5])
            ticket = self.t.call("O", "repairs", 201, body, "report")
        backup = self.path.with_name("backup.sqlite")
        with (
            closing(sqlite3.connect(self.path)) as db,
            closing(sqlite3.connect(backup)) as target,
        ):
            db.backup(target)
        with self.server(backup) as self.t.port:
            self.now += DAY - 101
            self.assertEqual(self.upload(form(raw), 200), img)
            self.now += 1
            self.assertEqual(self.upload(form(raw), 409)["code"], "RETRY_EXPIRED")
            self.t.call(
                "O", "repairs", 409, dict(self.t.body, attachmentIds=ids[5:]), "expired"
            )
            self.assertEqual(self.t.call("O", "repairs", 200, body, "report"), ticket)
            self.now += 100
            self.assertEqual(
                self.t.call("O", "repairs", 409, body, "report")["code"],
                "RETRY_EXPIRED",
            )
        with closing(sqlite3.connect(backup)) as db:
            rows = db.execute(
                "SELECT id,repair_id,digest,content FROM photo JOIN photo_blob ON photo.site=photo_blob.site AND photo.id=photo_blob.photo_id"
            ).fetchall()
            self.assertEqual(len(rows), 6)
            for photo, repair, digest, content in rows:
                self.assertEqual(content, png(ids.index(photo) + 1))
                self.assertEqual(digest, hashlib.sha256(content).hexdigest())
                self.assertEqual(repair, ticket["id"] if photo in ids[:5] else None)
            self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
            self.assertEqual(db.execute("SELECT count(*) FROM repair").fetchone(), (1,))

    def test_blob_failure_and_missing_bytes(self):
        with closing(sqlite3.connect(self.path)) as db:
            db.execute(
                "CREATE TRIGGER fail_blob BEFORE INSERT ON photo_blob BEGIN SELECT RAISE(ABORT,'synthetic'); END"
            )
            with self.server() as self.t.port:
                self.upload(form(png()), 400)
                self.assertEqual(
                    db.execute("SELECT count(*) FROM photo").fetchone(), (0,)
                )
                self.assertEqual(
                    db.execute("SELECT count(*) FROM photo_retry").fetchone(), (0,)
                )
                db.execute("DROP TRIGGER fail_blob")
                one = self.upload(form(png()), 201)
                two = self.upload(form(png(2)), 201, "two")
                with db:
                    db.execute("DELETE FROM photo_blob WHERE photo_id=?", (two["id"],))
                self.upload(form(png(2)), 409, "two")
                self.t.call(
                    "O",
                    "repairs",
                    409,
                    dict(self.t.body, attachmentIds=[one["id"], two["id"]]),
                    "report",
                )
                self.assertEqual(
                    db.execute("SELECT count(repair_id) FROM photo").fetchone(), (0,)
                )
                self.assertEqual(
                    db.execute("SELECT count(*) FROM repair").fetchone(), (0,)
                )
