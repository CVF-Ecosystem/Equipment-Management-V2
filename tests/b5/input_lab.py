"""B6 usable, stage 2 (S08-S13): real API, isolated PostgreSQL, generated data only."""

import argparse
import datetime
import hashlib
import io
import json
import random
import subprocess
import sys
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from http.client import HTTPConnection
from threading import Barrier

from catalog import DIST, HERE, b3, base
from catalog_api import parallel
from catalog_preview import FIELDS, SAMPLE
from check_import import create
from flow_lab import build_flow, seed
from import_lab import build_import
from life_lab import T, assign, asset, book, decision
from offline_lab import build_offline
from usable_lab import NEW_FILES, UsableLab, digest, rows

DAY = 86_400_000
EXCEL_RESAVED = HERE / "fixtures" / "excel_resaved.xlsx"
MARKS = (b"Exif", b"GPSMARK", b"XMPMARK", b"NOTEMARK", b"IPTCMARK", b"JFIF")


class InputLab(UsableLab):
    extras = NEW_FILES + ("input.sql",)

    def send(self, path, token=None, data=None, headers=None, method=None):
        """Any route, returning the raw answer."""
        headers = dict(headers or {})
        if token:
            headers["Authorization"] = "Bearer " + token
        with closing(HTTPConnection("127.0.0.1", self.port, timeout=30)) as c:
            c.request(method or ("GET" if data is None else "POST"), path, data, headers)
            r = c.getresponse()
            got = {k.lower(): v for k, v in r.getheaders()}
            return r.status, r.read(), got

    def upload(self, token, data, key, status=201, path="/v2/photos", kind="image/jpeg"):
        body = (
            b'--boundary\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\n'
            b"Content-Type: " + kind.encode() + b"\r\n\r\n" + data + b"\r\n--boundary--\r\n"
        )
        headers = {
            "Content-Type": "multipart/form-data; boundary=boundary",
            "Idempotency-Key": key,
        }
        code, raw, _ = self.send(path, token, body, headers)
        value = json.loads(raw)
        assert code == status, (key, code, status, value)
        return value

    def photo(self, token, pid, status=200):
        code, raw, headers = self.send("/v2/photos/" + pid, token)
        assert code == status, (pid, code, status, raw[:200])
        if status == 200:
            assert headers["cache-control"] == "no-store"
            assert headers["x-content-type-options"] == "nosniff"
            return raw, headers["content-type"]
        value = json.loads(raw)
        value.pop("requestId")
        return value

    def mine(self, token, query="", status=200):
        code, value, _ = self.http("/v2/my-repairs" + query, token)
        assert code == status, (query, code, value)
        return value

    def stored(self):
        return {f.name: f.read_bytes() for f in self.files.iterdir()}


class BeforeInput(InputLab):
    extras = NEW_FILES


def report(lab, token, photos, key, equipment="001", status=201):
    body = {"equipmentId": equipment, "description": "Đèn báo lỗi " + key, "attachmentIds": photos}
    return lab.call("repairs", token, body, key, status)


def assigned(lab, manager, ticket, person="A-NV03"):
    lab.call(f"repairs/{ticket['id']}/assign", manager, {"version": 1, "assignee": person}, "as-" + ticket["id"])


def closed(lab, tech, ticket, version=2):
    lab.call(f"repairs/{ticket['id']}/close", tech, {"version": version, "work": "Đã thay đèn"}, "cl-" + ticket["id"])


# ---------------------------------------------------------------- generated JPEG


def segment(marker, body):
    return bytes([0xFF, marker]) + (len(body) + 2).to_bytes(2, "big") + body


def jpeg(width=64, height=64, meta=b"", sof=0xC0, quant=b"\0" + b"\x10" * 64):
    """A grayscale picture with one-code Huffman tables: two zero bits per block."""
    frame = bytes([8]) + height.to_bytes(2, "big") + width.to_bytes(2, "big") + b"\x01\x01\x11\x00"
    table = bytes([1]) + bytes(15) + b"\x00"
    bits = 2 * ((width + 7) // 8) * ((height + 7) // 8)
    coded = bytearray(bits // 8)
    if bits % 8:
        coded.append((1 << (8 - bits % 8)) - 1)
    return (
        b"\xff\xd8" + meta + segment(0xDB, quant) + segment(sof, frame)
        + segment(0xC4, b"\x00" + table) + segment(0xC4, b"\x10" + table)
        + segment(0xDA, b"\x01\x01\x00\x00\x3f\x00") + bytes(coded) + b"\xff\xd9"
    )


def exif(orientation=None, order="<"):
    def n(value, size):
        return value.to_bytes(size, "little" if order == "<" else "big")

    entries = [] if orientation is None else [n(0x0112, 2) + n(3, 2) + n(1, 4) + n(orientation, 2) + n(0, 2)]
    head = (b"II" if order == "<" else b"MM") + n(42, 2) + n(8, 4)
    ifd = n(len(entries), 2) + b"".join(entries) + n(0, 4)
    return segment(0xE1, b"Exif\0\0" + head + ifd + b"GPSMARK 10.762622 106.660172")


def metadata():
    return (
        segment(0xE0, b"JFIF\0\x01\x01\x00\x00\x01\x00\x01\x00\x00")
        + exif(1)
        + segment(0xE1, b"http://ns.adobe.com/xap/1.0/\0XMPMARK")
        + segment(0xED, b"Photoshop 3.0\0IPTCMARK")
        + segment(0xFE, b"NOTEMARK")
    )


# ---------------------------------------------------------------- S08


def jpeg_rules(lab):
    op, a, tech, admin = map(lab.login, ["A-NV01", "A-M", "A-NV03", "A-D"])
    good = jpeg()
    before, files = lab.counts(), lab.stored()

    zipped = io.BytesIO()
    with zipfile.ZipFile(zipped, "w") as z:
        z.writestr("note.txt", "hidden")
    png = b3["png"]()
    start = good.index(b"\xff\xda") + 10
    wrong = {
        "cut-early": good[:40],
        "cut-scan": good[:-8],
        "cut-scan-with-end": good[:-8] + b"\xff\xd9",
        "trailing": good + b"x",
        "polyglot-zip": good + zipped.getvalue(),
        "second-picture": good + good,
        "extra-coded-data": good[:-2] + b"\x12\x34\xff\xd9",
        "data-in-table": jpeg(quant=b"\0" + b"\x10" * 64 + b"hidden bytes"),
        "table-twice": jpeg(meta=segment(0xDB, b"\0" + b"\x10" * 64)),
        "between-segments": b"\xff\xd8hidden" + good[2:],
        "no-scan": good[: good.index(b"\xff\xda")] + b"\xff\xd9",
        "bad-huffman": good[:start] + b"\xff\x00" * 16 + b"\xff\xd9",
        "progressive": jpeg(sof=0xC2),
        "sixteen-blocks": good.replace(b"\x01\x01\x11\x00", b"\x03\x01\x22\x00\x02\x22\x00\x03\x22\x00"),
        "four-colours": good.replace(b"\x00\x40\x00\x40\x01\x01\x11\x00", b"\x00\x40\x00\x40\x04\x01\x11\x00"),
        "png-as-jpeg": png,
        "text": b"not a picture",
        "start-only": b"\xff\xd8\xff\xd9",
    }
    for name, data in wrong.items():
        assert lab.upload(op, data, name, 415)["code"] == "TYPE", name
    for name, data in {"wide": jpeg(1601, 8), "tall": jpeg(8, 1601)}.items():
        assert lab.upload(op, data, name, 413)["code"] == "SIZE", name
    huge = jpeg(meta=segment(0xFE, bytes(65000)) * 33)
    assert len(huge) > 2 * 1024 * 1024
    assert lab.upload(op, huge, "huge", 413)["code"] == "SIZE"
    lab.upload(op, good, "as-png", 415, kind="image/png")
    lab.upload(op, good, "old-route", 415, path="/v1/photos", kind="image/jpeg")
    # A turned picture would lie once its Exif is gone, so it is refused.
    for turned, order in ((3, "<"), (6, "<"), (8, ">"), (2, ">")):
        value = lab.upload(op, jpeg(meta=exif(turned, order)), f"turn{turned}", 415)
        assert value["code"] == "ORIENTATION", value
    lab.upload(None, good, "anonymous", 401)
    for who in (a, tech, admin):
        lab.upload(who, good, "role", 403)
    assert lab.counts() == before and lab.stored() == files
    print("S08a truncated, polyglot, trailing, progressive, oversize, turned JPEG refused; nothing stored", flush=True)

    sent = jpeg(128, 96, meta=metadata())
    assert all(mark in sent for mark in MARKS)
    value = lab.upload(op, sent, "gps")
    stored = (lab.files / (value["id"] + ".jpg")).read_bytes()
    assert stored == jpeg(128, 96)
    assert not any(mark in stored for mark in MARKS)
    recorded = lab.sql(f"SELECT digest FROM photo WHERE id='{value['id']}'")
    fingerprint = lab.sql("SELECT fingerprint FROM request_result WHERE operation='photo' AND request_key='gps'")
    assert recorded == hashlib.sha256(stored).hexdigest()
    assert fingerprint == hashlib.sha256(sent).hexdigest()
    assert lab.upload(op, sent, "gps", 200) == value
    assert lab.upload(op, jpeg(), "gps", 409)["code"] == "KEY_REUSED"
    assert lab.upload(op, jpeg(128, 96), "gps", 409)["code"] == "KEY_REUSED"
    lab.upload(op, jpeg(1600, 1600), "largest")
    lab.upload(op, jpeg(meta=exif(order=">")), "exif-without-turn")
    lab.clock(T + DAY - 1)
    op = lab.login("A-NV01")
    assert lab.upload(op, sent, "gps", 200) == value
    lab.clock(T + DAY)
    assert lab.upload(op, sent, "gps", 409)["code"] == "RETRY_EXPIRED"
    assert report(lab, op, [value["id"]], "late", status=409)["code"] == "PHOTO_UNAVAILABLE"
    lab.clock(T)
    print("S08b GPS and other metadata removed by the server; retries keyed on received bytes, 24 h", flush=True)


def attach(lab):
    op, a, tech = map(lab.login, ["A-NV01", "A-M", "A-NV03"])
    png = b3["png"]()
    pictures = [lab.upload(op, jpeg(8 * (i + 1), 8), f"p{i}")["id"] for i in range(5)]
    old = lab.call("photos", op, png, "old", 201)["id"]
    report(lab, op, pictures + [old], "six", status=400)
    five = report(lab, op, pictures, "five")
    mixed_new = lab.upload(op, jpeg(48, 48), "mix")["id"]
    mixed = report(lab, op, [old, mixed_new], "mixed")
    base["wait"](lambda: lab.sql("SELECT count(*) FROM jobs WHERE result='MATCH'") == "7", 25)
    assert lab.sql("SELECT count(*) FROM jobs WHERE result='MISMATCH'") == "0"
    shown = {x["id"]: x for x in lab.v2("workshop", a)["items"]}
    assert sorted(shown[five["id"]]["photoIds"]) == sorted(pictures)
    assert sorted(shown[mixed["id"]]["photoIds"]) == sorted([old, mixed_new])
    assigned(lab, a, mixed)
    (item,) = lab.v2("workshop", tech)["items"]
    assert sorted(item["photoIds"]) == sorted([old, mixed_new])
    assert lab.photo(a, old) == (png, "image/png")
    assert lab.photo(a, mixed_new) == (jpeg(48, 48), "image/jpeg")

    # The startup check and the worker read both kinds, and notice a changed file.
    lab.shutdown()
    lab.boot_import(seed=False)
    assert lab.health() == 200
    a = lab.login("A-M")
    target = lab.files / (mixed_new + ".jpg")
    content = target.read_bytes()
    target.write_bytes(content + b" ")
    assert lab.photo(a, mixed_new, 409)["code"] == "PHOTO_UNAVAILABLE"
    lab.shutdown()
    failed = subprocess.run(
        ["node", str(HERE.parents[1] / "platform/b3/dist/main.js"), "api"],
        env=lab.env(), capture_output=True, timeout=20, check=False,
    )
    assert failed.returncode != 0 and b"PHOTO_MISMATCH" in failed.stderr, failed.stderr[-300:]
    target.write_bytes(content)
    lab.boot_import(seed=False)
    assert lab.health() == 200
    print("S08c five photos attach, six refused, PNG and JPEG read by worker, startup check and view", flush=True)


def photo_cap(lab):
    op, other = map(lab.login, ["A-NV01", "A-NV02"])
    unattached = "SELECT count(*) FROM photo WHERE owner='A-NV01' AND repair_id IS NULL"
    first = None
    for i in range(49):
        value = lab.upload(op, jpeg(), f"cap{i}")
        first = first or value
    # Four at once for the last place: exactly one gets it.
    barrier = Barrier(4)

    def race(i):
        barrier.wait(10)
        body = (
            b'--boundary\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\n'
            b"Content-Type: image/jpeg\r\n\r\n" + jpeg() + b"\r\n--boundary--\r\n"
        )
        headers = {"Content-Type": "multipart/form-data; boundary=boundary", "Idempotency-Key": f"race{i}"}
        return lab.send("/v2/photos", op, body, headers)[0]

    with ThreadPoolExecutor(4) as pool:
        assert sorted(pool.map(race, range(4))) == [201, 429, 429, 429]
    assert lab.sql(unattached) == "50"
    files = lab.stored()
    assert lab.upload(op, jpeg(), "one-more", 429)["code"] == "PHOTO_LIMIT"
    assert lab.stored() == files
    assert lab.upload(op, jpeg(), "cap0", 200) == first
    lab.upload(other, jpeg(), "other-person")
    # The older contract keeps its own behaviour.
    lab.call("photos", op, b3["png"](), "old-contract", 201)
    used = [x.split("|")[0] for x in lab.sql(
        "SELECT photo_id FROM request_result WHERE actor='A-NV01' AND request_key IN ('cap1','cap2')"
    ).splitlines()]
    report(lab, op, used, "frees")
    assert lab.sql(unattached) == "49"
    lab.upload(op, jpeg(), "after-attach")
    assert lab.upload(op, jpeg(), "full-again", 429)["code"] == "PHOTO_LIMIT"
    lab.clock(T + DAY)
    lab.upload(lab.login("A-NV01"), jpeg(), "after-expiry")
    lab.clock(T)
    print("S08d 51st unattached photo refused, also in parallel; attaching and expiry free places", flush=True)


# ---------------------------------------------------------------- S09 and S10


def same_as_unknown(lab, token, pid):
    missing = lab.photo(token, "f" * 32, 404)
    assert lab.photo(token, pid, 404) == missing == {"code": "NOT_FOUND", "message": "NOT_FOUND"}, pid


def photo_access(lab):
    a, b, op, other, tech, next_tech, admin = map(
        lab.login, ["A-M", "B-M", "A-NV01", "A-NV02", "A-NV03", "A-NV04", "A-D"]
    )
    content = jpeg(40, 24)
    pid = lab.upload(op, content, "seen")["id"]
    loose = lab.upload(op, jpeg(), "loose")["id"]
    for who in (op, a, tech, admin, b):
        same_as_unknown(lab, who, loose)
    ticket = report(lab, op, [pid], "visible")
    assert lab.photo(op, pid) == lab.photo(a, pid) == (content, "image/jpeg")
    same_as_unknown(lab, tech, pid)
    assigned(lab, a, ticket)
    assert lab.photo(tech, pid) == (content, "image/jpeg")
    for who in (other, next_tech, admin, b):
        same_as_unknown(lab, who, pid)
    assert lab.photo(None, pid, 401)["code"] == "SESSION"
    assert lab.photo("0" * 64, pid, 401)["code"] == "SESSION"
    assert lab.send(f"/v2/photos/{pid}?token={op}")[0] == 401
    assert lab.send(f"/v2/photos/{pid}?x=1", op)[0] == 400
    for bad in ("..%2F..%2Fmain", "a.jpg", "x" * 81):
        assert lab.send("/v2/photos/" + bad, a)[0] == 404, bad

    lab.reassign(a, ticket["id"], 2, "A-NV04", "swap")
    same_as_unknown(lab, tech, pid)
    assert lab.photo(next_tech, pid)[0] == content
    closed(lab, next_tech, ticket, 3)
    assert lab.photo(next_tech, pid)[0] == content

    # The vehicle goes to someone else: the reporter keeps the own ticket, the new holder sees nothing.
    assign(lab, a, "A-NV02")
    assert lab.photo(op, pid)[0] == content
    same_as_unknown(lab, other, pid)
    report(lab, op, [], "no-longer-mine", status=404)
    # And to another site.
    lab.clock(T + 1000)
    decision(lab, b, book(lab, a, "B"), code="B-001")
    assert lab.photo(op, pid)[0] == content and lab.photo(a, pid)[0] == content
    same_as_unknown(lab, b, pid)
    assert [x["id"] for x in lab.mine(op)["items"]].count(ticket["id"]) == 1

    # Locked account and inactive employee lose the session; another role loses the reporter's view.
    lab.v2("accounts/A-NV01/lock", admin, {})
    assert lab.photo(op, pid, 401)["code"] == "SESSION"
    lab.mine(op, status=401)
    lab.v2("accounts/A-NV01/unlock", admin, {})
    op = lab.login("A-NV01")
    assert lab.photo(op, pid)[0] == content
    lab.sql("UPDATE employee SET active=false WHERE site='A' AND id='NV01'")
    assert lab.photo(op, pid, 401)["code"] == "SESSION"
    lab.sql("UPDATE employee SET active=true WHERE site='A' AND id='NV01'")
    change = (
        "SET session_replication_role = replica;"
        "UPDATE employee SET role='{0}' WHERE site='A' AND id='NV01';"
        "UPDATE member SET role='{0}' WHERE site='A' AND id='A-NV01'"
    )
    op = lab.login("A-NV01")
    lab.sql(change.format("TECH"))
    same_as_unknown(lab, op, pid)
    lab.mine(op, status=403)
    lab.sql(change.format("OPERATOR"))
    assert lab.photo(op, pid)[0] == content
    print("S09 reporter, assigned technician and site manager only; same 404 for everyone else", flush=True)


def my_tickets(lab):
    a, b, op, other, tech, admin = map(lab.login, ["A-M", "B-M", "A-NV01", "A-NV02", "A-NV03", "A-D"])
    assert lab.mine(op) == {"items": []}
    made = []
    for i in range(7):
        lab.clock(T + i // 2)  # pairs share a time, so the id breaks the tie
        photos = [lab.upload(op, jpeg(), f"m{i}")["id"]] if i == 6 else []
        made.append(report(lab, op, photos, f"mine{i}")["id"])
    lab.clock(T + 10)
    assigned(lab, a, {"id": made[0]})
    closed(lab, tech, {"id": made[0]})
    everything = lab.mine(op)["items"]
    assert [x["id"] for x in everything] == sorted(
        made, key=lambda i: (-(T + made.index(i) // 2), i)
    )
    newest = next(x for x in everything if x["id"] == made[6])
    assert newest == {
        "id": made[6], "code": "001", "description": "Đèn báo lỗi mine6", "state": "REPORTED",
        "openedMs": T + 3, "closedMs": None, "work": None, "photos": newest["photos"],
    } and len(newest["photos"]) == 1
    done = next(x for x in everything if x["id"] == made[0])
    assert (done["state"], done["closedMs"], done["work"]) == ("CLOSED", T + 10, "Đã thay đèn")

    one = lab.mine(op, "?limit=3")
    assert len(one["items"]) == 3
    cursor = "?limit=3&cursor=" + one["nextCursor"]
    # A cursor belongs to the session that got it.
    for who in (lab.login("A-NV01"), other):
        assert lab.mine(who, cursor, 400)["code"] == "CURSOR"
    assert lab.mine(op, "?cursor=" + "0" * 32, 400)["code"] == "CURSOR"
    lab.mine(op, "?limit=0", 400)
    lab.mine(op, "?site=B", 400)
    # The vehicle is given to a colleague between two pages: the own tickets are still all there.
    assign(lab, a, "A-NV02")
    two = lab.mine(op, cursor)
    three = lab.mine(op, "?limit=3&cursor=" + two["nextCursor"])
    assert "nextCursor" not in three
    assert [x["id"] for p in (one, two, three) for x in p["items"]] == [x["id"] for x in everything]
    assert lab.mine(other) == {"items": []}
    report(lab, op, [], "gone", status=404)
    theirs = report(lab, other, [], "theirs")["id"]
    assert [x["id"] for x in lab.mine(other)["items"]] == [theirs]
    assert theirs not in [x["id"] for x in lab.mine(op)["items"]]
    for who in (a, tech, admin):
        lab.mine(who, status=403)
    lab.mine(None, status=401)
    # A retired vehicle keeps its history for the reporter too.
    for i, rid in enumerate(made[1:] + [theirs]):
        assigned(lab, a, {"id": rid})
        closed(lab, tech, {"id": rid})
    lab.clock(T + 100)
    decision(lab, a, book(lab, a, None))
    assert len(lab.mine(op)["items"]) == 7 and all(x["code"] == "001" for x in lab.mine(op)["items"])
    assert lab.photo(op, newest["photos"][0])[1] == "image/jpeg"
    print("S10 own tickets only, paged per session, kept after the vehicle is gone", flush=True)


# ---------------------------------------------------------------- S11


def tables(groups=(), people=(), equipment=(), assignments=()):
    return {"tables": [[list(r) for r in x] for x in (groups, [], people, equipment, assignments)]}


def when(ms):
    return datetime.datetime.fromtimestamp(ms / 1000, datetime.UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


SOON = T + 10 * DAY
LATER = SOON + DAY


def period(vehicle, person, start=SOON, end=LATER):
    return (vehicle, person, when(start), when(end))


def preview(lab, manager, body, errors=()):
    status, value, _ = lab.http("/v2/import/preview", manager, body)
    if errors:
        assert status == 400 and value["errors"] == list(errors), (status, value)
        return value
    assert status == 200, value
    return {"previewId": value["previewId"], **body}


def confirm(lab, manager, pending, status=200):
    code, value, _ = lab.http("/v2/import/confirm", manager, pending)
    assert code == status, (code, value)
    return value


def overlaps(lab):
    return lab.sql("""SELECT count(*) FROM catalog_assignment x JOIN catalog_assignment y
        ON (x.site, x.equipment) = (y.site, y.equipment) AND x.assignment_id < y.assignment_id
        WHERE x.cancelled_ms IS NULL AND y.cancelled_ms IS NULL
          AND x.starts_ms < y.ends_ms AND y.starts_ms < x.ends_ms""")


def later_imports(lab):
    a, b, admin = map(lab.login, ["A-M", "B-M", "A-D"])
    at = "Phân công · dòng 2 · "
    # An old group, an old vehicle and an old person, together with new rows.
    body = tables(
        equipment=[("M01", "Xe mới", " n01 ")],
        assignments=[period("m01", "nv02"), period("xn-02", "NV02", LATER, LATER + DAY)],
    )
    confirm(lab, a, preview(lab, a, body))
    assert lab.sql("SELECT group_code FROM catalog_equipment WHERE site='A' AND equipment='M01'") == "N01"
    assert lab.sql("SELECT string_agg(equipment,',' ORDER BY starts_ms) FROM catalog_assignment "
                   f"WHERE site='A' AND employee='NV02' AND starts_ms>={SOON}") == "M01,XN-02"
    # Periods may touch but not overlap, also against what an earlier import or a manager made.
    confirm(lab, a, preview(lab, a, tables(assignments=[period("XN-02", "NV01", SOON, LATER)])))
    preview(lab, a, tables(assignments=[period("XN-02", "NV01", SOON + 1000, SOON + 2000)]),
            [at + "C2 · Trùng thời gian phân công xe"])
    preview(lab, a, tables(assignments=[period("001", "NV02")]), [at + "C2 · Trùng thời gian phân công xe"])
    # The same rows are still refused as new codes.
    preview(lab, a, tables(groups=[("N01", "Trùng")]), ["Nhóm · dòng 2 · A2 · Mã đã có tại địa điểm"])
    preview(lab, a, tables(equipment=[("001", "Trùng", "N01")]), ["Thiết bị · dòng 2 · A2 · Mã đã có tại địa điểm"])
    preview(lab, a, tables(people=[("NV01", "Trùng")]), ["Nhân viên · dòng 2 · A2 · Mã đã có tại địa điểm"])
    preview(lab, a, tables(equipment=[("M02", "Xe", "N99")]), ["Thiết bị · dòng 2 · C2 · Không có nhóm tương ứng"])
    preview(lab, a, tables(assignments=[period("Z99", "NV01")]), [at + "A2 · Không có xe tương ứng"])
    preview(lab, a, tables(assignments=[period("M01", "NV99", LATER, LATER + DAY)]),
            [at + "B2 · Không có nhân viên tương ứng"])
    preview(lab, a, tables(assignments=[period("M01", "NV03", LATER, LATER + DAY)]),
            [at + "B2 · Nhân viên cần vai trò vận hành"])
    # Another site's records are not references.
    preview(lab, b, tables(assignments=[period("M01", "NV02")]), [at + "A2 · Không có xe tương ứng"])
    person = at + "B2 · Nhân viên đã ngừng hoạt động hoặc tài khoản đang khóa"
    free = tables(assignments=[period("M01", "NV02", LATER, LATER + DAY)])
    pending = preview(lab, a, free)
    lab.v2("accounts/A-NV02/lock", admin, {})
    preview(lab, a, free, [person])
    assert confirm(lab, a, pending, 409)["errors"] == [person]
    lab.v2("accounts/A-NV02/unlock", admin, {})
    lab.sql("UPDATE employee SET active=false WHERE site='A' AND id='NV02'")
    preview(lab, a, free, [person])
    lab.sql("UPDATE employee SET active=true WHERE site='A' AND id='NV02'")
    print("S11a old group, vehicle and person reused; overlap, role, lock and duplicates refused", flush=True)

    # A manager changes things between the preview and the confirmation.
    lab.sql("DELETE FROM catalog_assignment WHERE site='A' AND equipment='M01'")
    pending = preview(lab, a, tables(assignments=[period("M01", "NV02")]))
    assign(lab, a, "A-NV01", "M01")
    assert confirm(lab, a, pending, 409)["errors"] == [at + "C2 · Trùng thời gian phân công xe"]
    before = lab.sql("SELECT count(*) FROM catalog_assignment")
    lab.clock(T + 1)
    pending = preview(lab, a, tables(assignments=[period("XN-02", "NV02", LATER + DAY, LATER + 2 * DAY)]))
    request = book(lab, a, "B", "XN-02")
    waiting = at + "A2 · Xe đang chờ chuyển hoặc thanh lý"
    assert confirm(lab, a, pending, 409)["errors"] == [waiting]
    preview(lab, a, tables(assignments=[period("XN-02", "NV02", LATER + DAY, LATER + 2 * DAY)]), [waiting])
    moved = decision(lab, b, request, code="B-XN")["equipment"]
    value = confirm(lab, a, pending, 409)
    assert value["code"] == "CONFLICT" and "errors" not in value, value
    gone = at + "A2 · Xe không còn hoạt động tại địa điểm"
    preview(lab, a, tables(assignments=[period("XN-02", "NV02", LATER + DAY, LATER + 2 * DAY)]), [gone])
    assert lab.sql("SELECT count(*) FROM catalog_assignment") == before
    # A vehicle that arrived has a local id of its own.
    assert moved != "B-XN"
    confirm(lab, b, preview(lab, b, tables(assignments=[period("B-XN", "NV01")])))
    assert lab.sql(f"SELECT employee FROM catalog_assignment WHERE site='B' AND equipment='{moved}' "
                   "AND cancelled_ms IS NULL") == "NV01"
    assert overlaps(lab) == "0"
    print("S11b confirm rechecks reassignment, pending and accepted transfer; arrived vehicle assigned", flush=True)


def same_new_code(lab):
    """An import adds a code while a transfer brings a vehicle in under that code."""
    a, b = map(lab.login, ["A-M", "B-M"])
    confirm(lab, a, preview(lab, a, tables(equipment=[("W01", "Xe chuyển", "N01")])))
    lab.sql(f"INSERT INTO equipment_qr(site, equipment, token) VALUES ('A', 'W01', '{'a' * 32}')")
    request = book(lab, a, "B", "W01")
    pending = preview(lab, b, tables(equipment=[("DUP", "Xe nhập", "N01")]))
    lab.clock(T + 50)
    # Stops the transfer just after it has added the vehicle at the new site.
    release = lab.hold("SELECT 1 FROM equipment_qr WHERE equipment='W01' FOR UPDATE")
    with ThreadPoolExecutor(2) as pool:
        moving = pool.submit(lab.http, "/v2/life/decide", b,
                             {"id": request, "action": "ACCEPT", "reason": "Nhận xe", "code": "DUP"})
        lab.waiting()
        adding = pool.submit(lab.http, "/v2/import/confirm", b, pending)
        lab.waiting(2)
        release()
        results = moving.result()[0], adding.result()[0]
    assert results == (200, 409), (results, [x for x in lab.entries() if x["event"] == "error"])
    assert lab.sql("SELECT count(*) FROM equipment WHERE site='B' AND code='DUP'") == "1"
    assert not [x for x in lab.entries() if x["event"] == "error"]

    # The import changed the assignments: a manager still looking at the older state is told so.
    seen = asset(lab, a, "XN-02")["version"]
    confirm(lab, a, preview(lab, a, tables(assignments=[period("XN-02", "NV02", SOON + 5 * DAY, SOON + 6 * DAY)])))
    body = {"equipment": "XN-02", "version": seen, "member": "A-NV01", "reason": "Đổi người"}
    status, value, _ = lab.http("/v2/life/assign", a, body)
    assert (status, value["code"]) == (409, "STALE"), (status, value)
    print("S11e same new code by import and transfer: one wins, no deadlock; stale assignment refused", flush=True)


def import_races(lab):
    a, b = map(lab.login, ["A-M", "B-M"])
    counter = "UPDATE catalog_import_state SET version=version WHERE site='A'"
    # The same lock order as a transfer: the vehicle first, the catalog counter last.
    # Vehicle 001 has an open-ended manual assignment: take it out of the way first.
    lab.sql("UPDATE catalog_assignment SET cancelled_ms=0 WHERE site='A' AND equipment='001'")
    for i, vehicle in enumerate(("001", "XN-02")):
        day = SOON + 20 * DAY + i * DAY
        pending = preview(lab, a, tables(assignments=[period(vehicle, "NV02", day, day + 1000)]))
        release = lab.hold(
            "SELECT 1 FROM equipment e JOIN catalog_equipment c ON (c.site,c.equipment)=(e.site,e.id) "
            f"WHERE e.site='A' AND e.id='{vehicle}' FOR UPDATE OF e,c"
        )
        with ThreadPoolExecutor(1) as pool:
            running = pool.submit(lab.http, "/v2/import/confirm", a, pending)
            lab.waiting()
            release(f"{counter}; COMMIT")
            status, value, _ = running.result()
        assert status == 200, (vehicle, status, value)
    print("S11c confirm waits on the vehicle before taking the counter: no deadlock", flush=True)

    # Confirm against an accepted transfer and a second import, many times.
    outcomes = []
    for i in range(8):
        code = f"R{i:02}"
        lab.clock(T + 100 + i)
        confirm(lab, a, preview(lab, a, tables(equipment=[(code, "Xe đua", "N01")])))
        first = preview(lab, a, tables(assignments=[period(code, "NV02", SOON + 40 * DAY + i * DAY, SOON + 40 * DAY + i * DAY + 1000)]))
        second = preview(lab, a, tables(equipment=[(f"S{i:02}", "Xe thứ hai", "N01")]))
        request = book(lab, a, "B", code)
        barrier = Barrier(3)

        def side(k):
            barrier.wait(10)
            if k < 2:
                return lab.http("/v2/import/confirm", a, (first, second)[k])[0]
            decision(lab, b, request, code=code)
            return 200

        with ThreadPoolExecutor(3) as pool:
            results = list(pool.map(side, range(3)))
        assert results[2] == 200 and set(results[:2]) <= {200, 409}, results
        outcomes.append(tuple(results[:2]))
    assert lab.sql("""SELECT count(*) FROM catalog_assignment a JOIN equipment e ON (e.site,e.id)=(a.site,a.equipment)
        WHERE e.lifecycle<>'ACTIVE' AND a.cancelled_ms IS NULL AND a.ends_ms>""" + str(T + 200)) == "0"
    # Two imports of the same site at once: one commits.
    lab.clock(T + 300)
    both = [preview(lab, a, tables(groups=[("G1", "Một")])), preview(lab, a, tables(groups=[("G1", "Hai")]))]
    assert sorted(parallel(lambda i: lab.http("/v2/import/confirm", a, both[i])[0])) == [200, 409]
    assert overlaps(lab) == "0"
    failures = [x for x in lab.entries() if x["event"] == "error"]
    assert not failures, failures
    print("S11d confirm against transfer and second import: no errors, outcomes", sorted(set(outcomes)), flush=True)


# ---------------------------------------------------------------- S12


def approvals(lab):
    a, b, op, admin, admin_b = map(lab.login, ["A-M", "B-M", "A-NV01", "A-D", "B-D"])
    log = "SELECT count(*) FROM employee_approval"
    codes = "SELECT count(*) FROM catalog_approved_employee"
    people = "SELECT (SELECT count(*) FROM employee)||'/'||(SELECT count(*) FROM member)||'/'||(SELECT count(*) FROM account)"
    before, accounts = int(lab.sql(codes)), lab.sql(people)

    def approve(who, body, status):
        code, value, _ = lab.http("/v2/employees/approve", who, body)
        assert code == status, (body, code, value)
        return value

    assert lab.v2("accounts", admin)["approve"] is True
    body = {"code": "  nv10 ", "role": "OPERATOR"}
    approve(None, body, 401)
    for who in (a, op):
        approve(who, body, 403)
    for bad in (
        {"code": "NV10"}, {"code": "NV10", "role": "MANAGER"}, {"code": "NV10", "role": "ACCOUNT_ADMIN"},
        {"code": "NV10", "role": "OPERATOR", "site": "B"}, {"code": "", "role": "TECH"},
        {"code": "nhân viên", "role": "TECH"}, {"code": "x" * 79, "role": "TECH"}, {"code": 7, "role": "TECH"},
        {"code": "=1", "role": "TECH"},
    ):
        assert approve(admin, bad, 400)["code"] == "INVALID", bad
    assert lab.sql(log) == "0"
    assert approve(admin, body, 201) == {"code": "NV10", "role": "OPERATOR"}
    assert approve(admin, body, 200) == {"code": "NV10", "role": "OPERATOR"}
    assert approve(admin, {"code": "Nv10", "role": "TECH"}, 409)["code"] == "CONFLICT"
    for taken in ("M", "D", "E-A-M", "E-A-D"):
        assert approve(admin, {"code": taken, "role": "TECH"}, 409)["code"] == "CONFLICT", taken
    assert int(lab.sql(codes)) == before + 1 and lab.sql(people) == accounts
    assert lab.sql("SELECT site||'|'||code||'|'||role||'|'||actor||'|'||occurred_ms FROM employee_approval") \
        == f"A|NV10|OPERATOR|A-D|{T}"
    # An imported employee is approved already: repeating it changes nothing, another role is refused.
    approve(admin, {"code": "NV01", "role": "OPERATOR"}, 200)
    approve(admin, {"code": "NV01", "role": "TECH"}, 409)
    # Each site has its own list.
    approve(admin_b, {"code": "NV10", "role": "TECH"}, 201)
    assert lab.sql("SELECT role FROM catalog_approved_employee WHERE site='A' AND code='NV10'") == "OPERATOR"
    # The approved code becomes an employee by import, then gets an account.
    confirm(lab, a, preview(lab, a, tables(people=[("NV10", "Người mới")])))
    assert lab.sql("SELECT role||'|'||member_id FROM employee WHERE site='A' AND id='NV10'") == "OPERATOR|A-NV10"
    new = create(lab, "A", "NV10")
    assert lab.v2("session", new)["role"] == "OPERATOR"
    print("S12 approval normalised, logged, repeatable; conflicts 409; only the site administrator", flush=True)


# ---------------------------------------------------------------- without and after install


def install_later(lab):
    a, op, admin = map(lab.login, ["A-M", "A-NV01", "A-D"])
    old = lab.call("photos", op, b3["png"](), "old", 201)["id"]
    ticket = report(lab, op, [old], "before")
    lab.upload(op, jpeg(), "no-route", 404)
    for path, token, body in [
        ("/v2/photos/" + old, op, None),
        ("/v2/my-repairs", op, None),
        ("/v2/employees/approve", admin, {"code": "NV10", "role": "TECH"}),
    ]:
        status, value, _ = lab.http(path, token, body)
        assert (status, value["code"]) == (404, "NOT_FOUND"), path
    assert set(lab.v2("accounts", admin)) == {"items", "recovery"}
    assert "photoIds" not in lab.v2("workshop", a)["items"][0]
    assert "x-real-input" not in lab.send("/v2/session", op)[2]
    # A later import still cannot refer to what is already there.
    preview(lab, a, tables(equipment=[("M01", "Xe", "N01")]), ["Thiết bị · dòng 2 · C2 · Không có nhóm tương ứng"])
    kept = {"repair": "*", "photo": "*", "request_result": "*", "account": "*", "catalog_approved_employee": "*"}
    before = {t: digest(lab, t, c) for t, c in kept.items()}
    lab.stop("api")
    lab.sql((HERE.parents[1] / "platform/b3/input.sql").read_text(encoding="utf-8-sig"))
    lab.start("api", B3_CLOCK="fixture")
    base["wait"](lambda: lab.health() == 200, 25)
    assert {t: digest(lab, t, c) for t, c in kept.items()} == before
    a, op = map(lab.login, ["A-M", "A-NV01"])
    assert lab.send("/v2/session", op)[2]["x-real-input"] == "1"
    assert lab.photo(op, old)[1] == "image/png" and lab.mine(op)["items"][0]["id"] == ticket["id"]
    assert lab.mine(op)["items"][0]["photos"] == [old]
    preview(lab, a, tables(equipment=[("M01", "Xe", "N01")]))
    print("Compatibility: 404 and old behaviour before input.sql; data kept and readable after", flush=True)


# ---------------------------------------------------------------- generated workbooks

MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
RELS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PACKAGE = "http://schemas.openxmlformats.org/package/2006"
NAMES = list(FIELDS)


def filled(**changes):
    """Header and rows of the five sheets. `changes` replaces rows by sheet number: s0..s4."""
    return [[list(FIELDS[n])] + [list(r) for r in changes.get(f"s{i}", SAMPLE[i])] for i, n in enumerate(NAMES)]


def members(sheets, prefix="x", names=NAMES, cell=None):
    """An .xlsx with prefixed namespaces and inline strings, as other programs than Excel write it."""
    p = prefix + ":" if prefix else ""
    ns = f'xmlns{":" + prefix if prefix else ""}="{MAIN}"'

    def inline(address, value):
        return f'<{p}c r="{address}" t="inlineStr"><{p}is><{p}t>{value}</{p}t></{p}is></{p}c>'

    parts = {
        "[Content_Types].xml": f'<Types xmlns="{PACKAGE}/content-types"/>',
        "xl/workbook.xml": f'<{p}workbook {ns} xmlns:r="{RELS}"><{p}sheets>'
        + "".join(f'<{p}sheet name="{n}" sheetId="{i}" r:id="rId{i}"/>' for i, n in enumerate(names, 1))
        + f"</{p}sheets></{p}workbook>",
        "xl/_rels/workbook.xml.rels": f'<Relationships xmlns="{PACKAGE}/relationships">'
        + "".join(
            f'<Relationship Id="rId{i}" Target="/xl/worksheets/sheet{i}.xml"/>' for i in range(1, len(names) + 1)
        )
        + "</Relationships>",
    }
    for i, rows_ in enumerate(sheets, 1):
        data = ""
        for r, values in enumerate(rows_, 1):
            cells = "".join(
                (cell or (lambda *a: None))(i, r, c, v) or ("" if v is None else inline(f"{chr(65 + c)}{r}", v))
                for c, v in enumerate(values)
            )
            data += f'<{p}row r="{r}">{cells}</{p}row>'
        parts[f"xl/worksheets/sheet{i}.xml"] = f"<{p}worksheet {ns}><{p}sheetData>{data}</{p}sheetData></{p}worksheet>"
    return parts


class Unseekable:
    """Makes zipfile write data descriptors, as streaming writers do."""

    def __init__(self):
        self.data = bytearray()

    def write(self, chunk):
        self.data += chunk
        return len(chunk)

    def flush(self):
        pass


def packed(parts, stream=False):
    out = Unseekable() if stream else io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, value in parts.items():
            z.writestr(name, value)
    return bytes(out.data) if stream else out.getvalue()


def patch_directory(data, name, **fields):
    """Rewrite values in the central directory entry of one member."""
    offsets = {"flags": (8, 2), "crc": (16, 4), "usize": (24, 4)}
    out = bytearray(data)
    at = out.index(b"PK\x01\x02")
    while out[at + 46 : at + 46 + int.from_bytes(out[at + 28 : at + 30], "little")] != name.encode():
        at = out.index(b"PK\x01\x02", at + 4)
    for field, value in fields.items():
        start, size = offsets[field]
        out[at + start : at + start + size] = value.to_bytes(size, "little")
    return bytes(out)


def deflated_member(name, stream, declared):
    """A one-member zip whose compressed bytes and declared size are given."""
    title = name.encode()
    fields = lambda *v: b"".join(n.to_bytes(s, "little") for n, s in v)
    common = fields((20, 2), (0, 2), (8, 2), (0, 4), (0, 4), (len(stream), 4), (declared, 4), (len(title), 2), (0, 2))
    local = b"PK\x03\x04" + common + title + stream
    central = b"PK\x01\x02" + fields((20, 2)) + common + fields((0, 2), (0, 2), (0, 2), (0, 4), (0, 4)) + title
    end = b"PK\x05\x06" + fields((0, 2), (0, 2), (1, 2), (1, 2), (len(central), 4), (len(local), 4), (0, 2))
    return local + central + end


def workbooks():
    """(file name, bytes, texts expected in the error list). No texts means the preview succeeds."""
    import openpyxl
    from openpyxl.styles import Font

    def library(rows_, edit=None):
        book_ = openpyxl.Workbook()
        book_.remove(book_.active)
        for name, data in zip(NAMES, rows_):
            sheet = book_.create_sheet(name)
            for row in data:
                sheet.append(row)
        if edit:
            edit(book_)
        out = io.BytesIO()
        book_.save(out)
        return out.getvalue()

    plain = members(filled())
    good = packed(plain)
    cases = []

    def add(name, data, *expected):
        cases.append((name, data, list(expected)))

    add("thu-vien-khac.xlsx", library(filled(), lambda b: b["Nhóm"].cell(5, 1).__setattr__("font", Font(bold=True))))
    add("tien-to-va-mo-ta.xlsx", packed(members(filled(), prefix="ns0"), stream=True))
    add("excel-luu-lai.xlsx", EXCEL_RESAVED.read_bytes())
    add("chu-dinh-dang.xlsx", packed({**plain, "xl/sharedStrings.xml": f'<sst xmlns="{MAIN}"><si><r><t>Xe </t></r><r><t>nâng</t></r><rPh><t>x</t></rPh></si></sst>',
        "xl/worksheets/sheet1.xml": plain["xl/worksheets/sheet1.xml"].replace(
            '<x:c r="B2" t="inlineStr"><x:is><x:t>Xe nâng</x:t></x:is></x:c>', '<x:c r="B2" t="s"><x:v>0</x:v></x:c><x:c r="F2" s="1"/>')}))
    add("du-200-dong.xlsx", packed(members(filled(s0=[("N%03d" % i, "Nhóm") for i in range(200)], s3=[], s4=[]))))
    add("o-so.xlsx", library(filled(s3=[(1, "Xe", "N01")], s4=[])), "Thiết bị · dòng 2 · A2 · Ô đang là số hoặc ngày")
    start = datetime.datetime(2026, 12, 1)
    add("o-ngay.xlsx", library(filled(s4=[("001", "NV01", start, "2026-12-05T00:00:00Z")])),
        "Phân công · dòng 2 · C2 · Ô đang là số hoặc ngày")
    add("cong-thuc.xlsx", library(filled(s0=[("N01", '=CONCAT("a","b")')])), "Nhóm · dòng 2 · B2 · Không nhận công thức")
    add("o-trong.xlsx", packed(members(filled(s3=[("001", None, "N01")], s4=[]))), "Thiết bị · dòng 2 · B2 · Ô trống")
    add("dong-trong.xlsx", packed(members(filled(s0=[("N01", "a"), (None, None), ("N02", "b")]))), "Nhóm · dòng 3 · Dòng trống")
    add("thua-cot.xlsx", packed(members(filled(s0=[("N01", "a", "thừa")]))), "Nhóm · dòng 2 · C2 · Ô nằm ngoài")
    add("sai-tieu-de.xlsx", packed(members([[["Mã", "Tên"]]] + filled()[1:])), "Nhóm · dòng 1 · Tiêu đề")
    add("201-dong.xlsx", packed(members(filled(s0=[("N%03d" % i, "Nhóm") for i in range(201)]))), "Nhóm · Tối đa 200 dòng")
    add("thu-tu-dong.xlsx", packed({**plain, "xl/worksheets/sheet1.xml": plain["xl/worksheets/sheet1.xml"].replace('<x:row r="2">', '<x:row r="1">')}), "Tệp hỏng")
    sheet1 = plain["xl/worksheets/sheet1.xml"]
    for name, old, new in (
        ("o-sai-dong", '<x:c r="A2"', '<x:c r="A9"'), ("o-dia-chi-la", '<x:c r="A2"', '<x:c r="a2"'),
        ("o-trung", '<x:c r="B2"', '<x:c r="A2"'),
    ):
        assert old in sheet1
        add(name + ".xlsx", packed({**plain, "xl/worksheets/sheet1.xml": sheet1.replace(old, new)}), "Tệp hỏng")
    first = '<x:c r="A2" t="inlineStr"><x:is><x:t>N01</x:t></x:is></x:c>'
    assert first in sheet1
    for name, index in (("chi-so-rong", ""), ("chi-so-la", "9"), ("chi-so-am", "-1")):
        add(name + ".xlsx", packed({**plain, "xl/sharedStrings.xml": f'<sst xmlns="{MAIN}"><si><t>N01</t></si></sst>',
            "xl/worksheets/sheet1.xml": sheet1.replace(first, f'<x:c r="A2" t="s"><x:v>{index}</x:v></x:c>')}), "Tệp hỏng")
    # One text of nearly 1 MiB used by every cell: a few KiB would grow to hundreds of MiB.
    huge = members(filled(), cell=lambda i, r, c, v: f'<x:c r="{chr(65 + c)}{r}" t="s"><x:v>0</x:v></x:c>' if r > 1 else None)
    add("chu-qua-dai.xlsx", packed({**huge, "xl/sharedStrings.xml": f'<sst xmlns="{MAIN}"><si><t>{"a" * 1000000}</t></si></sst>'}),
        "Nhóm · dòng 2 · A2 · Ô dài quá 200 ký tự")
    add("dung-200-chu.xlsx", packed(members(filled(s0=[("N01", "ă" * 200)]))))
    add("trung-ten-bang.xlsx", packed(members(filled() + [[["a"]]], names=NAMES + ["Nhóm"])), "Cần đúng 5 bảng")
    add("trung-ma.xlsx", packed(members(filled(s0=[("N01", "a"), ("n01", "b")]))), "Nhóm · dòng 3 · A3 · Trùng mã trong bảng")
    add("sau-bang.xlsx", packed(members(filled() + [[["a"]]], names=NAMES + ["Thừa"])), "Cần đúng 5 bảng")
    add("sai-ten-bang.xlsx", packed(members(filled(), names=NAMES[:4] + ["Khác"])), "Cần đúng 5 bảng")
    add("co-macro.xlsx", packed({**plain, "xl/vbaProject.bin": b"x"}), "macro")
    add("kieu-macro.xlsx", packed({**plain, "[Content_Types].xml": '<Types><Override ContentType="application/vnd.ms-excel.sheet.macroEnabled.main+xml"/></Types>'}), "macro")
    add("ten.xlsm", good, "macro")
    add("lien-ket-so.xlsx", packed({**plain, "xl/externalLinks/externalLink1.xml": "<x/>"}), "liên kết ngoài")
    add("lien-ket-o.xlsx", library(filled(), lambda b: setattr(b["Nhóm"]["B2"], "hyperlink", "https://example.invalid/")), "liên kết ngoài")
    add("khong-phai-excel.xlsx", random.Random(1).randbytes(3000), "Tệp hỏng")
    add("cut.xlsx", good[: len(good) // 2], "Tệp hỏng")
    add("sai-crc.xlsx", patch_directory(good, "xl/workbook.xml", crc=1), "Tệp hỏng")
    add("mat-khau.xlsx", patch_directory(good, "xl/workbook.xml", flags=1), "mật khẩu")
    add("dinh-nghia-xml.xlsx", packed({**plain, "xl/workbook.xml": '<!DOCTYPE a [<!ENTITY b "cccccccc">]>' + plain["xl/workbook.xml"]}), "Tệp hỏng")
    add("qua-lon.xlsx", good + bytes(512 * 1024), "512 KiB")
    add("nhieu-phan.xlsx", packed({**plain, **{f"x/{i}.xml": "<a/>" for i in range(30)}}), "quá nhiều thành phần")
    # The stream breaks off after 3 MiB and claims 100 bytes: only stopping at the limit reports the size.
    compress = zlib.compressobj(9, zlib.DEFLATED, -15)
    stream = compress.compress(bytes(3 * 1024 * 1024)) + compress.flush()
    add("bom-nen-dut.xlsx", deflated_member("a.xml", stream[:-200], 100), "quá lớn sau khi giải nén")
    add("bom-nen.xlsx", patch_directory(packed({**plain, "xl/big.xml": bytes(100 * 1024 * 1024)}), "xl/big.xml", usize=10), "quá lớn sau khi giải nén")
    add("tong-qua-lon.xlsx", packed({**plain, **{f"xl/{i}.xml": bytes(900 * 1024) for i in range(5)}}), "quá lớn sau khi giải nén")
    return cases


# ---------------------------------------------------------------- Chrome


def chrome(lab, part):
    probe = DIST / "input-probe.js"
    script = (HERE / "input_journey.js").read_text(encoding="utf-8-sig")
    with probe.open("x", encoding="utf8") as f:
        f.write("export function runInput(accounts){\n" + script + "\n}")
    try:
        lab.accounts["catalogJourney"] = "input"
        lab.accounts["inputPart"] = part
        base["browser"](lab)
    finally:
        lab.accounts.pop("catalogJourney", None)
        lab.accounts.pop("inputPart", None)
        probe.unlink()


def web_operator(lab):
    chrome(lab, "operator")
    tickets = rows(lab, "SELECT r.id, r.description, (SELECT count(*) FROM photo p WHERE p.repair_id=r.id) AS photos "
                        "FROM repair r ORDER BY r.description")
    assert {x["description"]: x["photos"] for x in tickets} == {
        "Đèn cảnh báo sáng": 5, "Nháp cũ chưa gửi": 1, "Nháp cũ đã gửi ảnh": 1,
        "Nháp cũ mất phản hồi ảnh": 1, "Không kèm ảnh": 0,
    }, tickets
    # The lost response did not leave a second copy: only the fifty uploaded for the limit are loose.
    assert lab.sql("SELECT count(*) FROM photo WHERE repair_id IS NULL") == "50"
    stored = lab.stored()
    assert sum(name.endswith(".png") for name in stored) == 3
    for name, content in stored.items():
        if name.endswith(".jpg"):
            assert not any(mark in content for mark in (b"Exif", b"GPSMARK")), name
    print("S08 S10 Chrome: photos chosen, turned, limited, resent once; old drafts sent; own tickets shown", flush=True)

    chrome(lab, "staff")
    assert lab.sql("SELECT assignee FROM repair WHERE description='Đèn cảnh báo sáng'") == "A-NV03"
    assert lab.sql("SELECT string_agg(code||':'||role,',' ORDER BY code) FROM employee_approval") == "NV20:TECH"
    print("S09 S12 Chrome: manager and technician see the photos; administrator approves a code", flush=True)


def web_import(lab):
    folder = DIST / "input-fixtures"
    folder.mkdir()
    cases = workbooks()
    try:
        index = []
        for i, (name, content, expected) in enumerate(cases):
            (folder / f"{i}.bin").write_bytes(content)
            index.append({"file": f"{i}.bin", "name": name, "expected": expected})
        (folder / "index.json").write_text(json.dumps(index), encoding="utf8")
        chrome(lab, "import")
    finally:
        for file in folder.iterdir():
            file.unlink()
        folder.rmdir()
    assert lab.sql("SELECT counts::text FROM catalog_import_state WHERE site='C'") == "{1,1,2,2,2}"
    assert lab.sql("SELECT string_agg(code,',' ORDER BY code) FROM equipment WHERE site='C'") == "001,XN-02"
    print("S13 Chrome:", len(cases), "workbooks read or refused; downloaded sample imported", flush=True)


TRIALS = {
    "compat": [install_later],
    "photos": [jpeg_rules, attach],
    "cap": [photo_cap],
    "access": [photo_access],
    "mine": [my_tickets],
    "import": [later_imports],
    "races": [same_new_code, import_races],
    "approve": [approvals],
    "web": [web_operator],
    "xlsx": [web_import],
}


def trial(mode):
    lab = BeforeInput() if mode == "compat" else InputLab()
    print("Run", b3["ID"], mode, flush=True)
    try:
        seed(lab, fixture=True)
        for step in TRIALS[mode]:
            step(lab)
        lab.sensitive_logs()
        print("Log check OK", flush=True)
    finally:
        lab.cleanup()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=list(TRIALS))
    args = parser.parse_args()
    if args.only:
        b3["build"]()
        if args.only in ("web", "xlsx"):
            build_flow()
            build_offline()
            build_import()
        trial(args.only)
    else:
        for mode in TRIALS:
            subprocess.run(
                [sys.executable, "-B", HERE / "input_lab.py", "--only", mode],
                check=True,
            )
