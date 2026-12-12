"""C01, C03–C05 HTTP and database checks against a fresh synthetic catalog."""

import secrets
from copy import deepcopy
from datetime import UTC, datetime

from catalog_api import parallel
from catalog_preview import generate, parse

PREVIEW = "import/preview"
CONFIRM = "import/confirm"
STATUS = "import/status"
COUNTS = [1, 1, 2, 2, 2]
EMPTY = {"counts": [0] * 5, "version": 0}
DONE = {"counts": COUNTS, "version": 1}
DAY = 86_400_000


def ms(utc):
    return int(datetime.fromisoformat(utc).astimezone(UTC).timestamp() * 1000)


def proposed(lab, tok, body):
    res = lab.v2(PREVIEW, tok, body)
    assert res["counts"] == [len(t) for t in body["tables"]]
    assert res["previewId"]
    return {"previewId": res["previewId"], **body}


def create(lab, site, person):
    username = site + "-" + person
    admin = lab.login(site + "-D")
    lab.accounts[username] = secrets.token_hex(16) + "Z!9"
    payload = {
        "employee": person,
        "username": username,
        "password": lab.accounts[username],
    }
    assert lab.v2("accounts", admin, payload, 201)["member"] == username
    return lab.login(username)


def restricted(lab, tok, body, confirmation):
    lab.v2(STATUS, tok, status=403)
    lab.v2(PREVIEW, tok, body, 403)
    lab.v2(CONFIRM, tok, confirmation, 403)


def invalid(lab, tok, body):
    api = lab.v2
    for index, row in [
        (0, ["N01", "Nhóm trùng"]),
        (0, ["N99", "=1+1"]),
        (0, [7, "Mã phải là chữ"]),
        (1, ["L02", "x" * 201]),
        (2, ["NV03", "Sai nơi"]),
        (2, ["NV04", "Thêm vai trò", "MANAGER"]),
        (3, [" xn-02 ", "Trùng", "N01"]),
        (3, ["M99", "Không có nhóm", "N99"]),
        (4, ["001", "NV99", *body["tables"][4][0][2:]]),
        (4, ["001", "NV01", "2026-02-30T00:00:00Z", "2026-12-12T00:00:00Z"]),
        (4, ["001", "NV02", *body["tables"][4][0][2:]]),
    ]:
        wrong = deepcopy(body)
        wrong["tables"][index].append(row)
        result = api(PREVIEW, tok, wrong, 400)
        assert result["errors"] and all(isinstance(x, str) for x in result["errors"])
    big = deepcopy(body)
    big["tables"][0] = [[str(i), "G"] for i in range(201)]
    api(PREVIEW, tok, big, 400)
    api(PREVIEW, tok, {"tables": body["tables"][:4]}, 400)
    api(PREVIEW, tok, {"tables": [[] for _ in range(5)]}, 400)
    api(PREVIEW, tok, dict(body, site="A"), 400)
    api(PREVIEW, tok, dict(body, role="MANAGER"), 400)
    assert api(STATUS, tok) == EMPTY
    assert lab.sql("SELECT count(*) FROM equipment") == "0"


def verify(lab, body):
    api = lab.v2
    start = ms("2026-12-01T00:00:00Z")
    lab.clock(start - 1)
    a, b, c = (lab.login(site + "-M") for site in "ABC")
    for token in (a, b, c):
        assert api(STATUS, token) == EMPTY
    api(PREVIEW, body=body, status=401)
    invalid(lab, c, body)
    pending = proposed(lab, c, body)
    restricted(lab, lab.login("C-D"), body, pending)
    api(CONFIRM, b, pending, 404)
    api(CONFIRM, lab.login("C-M"), pending, 409)
    changed = deepcopy(pending)
    changed["tables"][0][0][1] = "Khác"
    api(CONFIRM, c, changed, 409)
    api(CONFIRM, c, dict(pending, site="B"), 400)
    api("logout", c, {})
    api(CONFIRM, c, pending, 401)
    c = lab.login("C-M")
    api(CONFIRM, c, pending, 409)
    denied = proposed(lab, c, body)
    lab.sql("UPDATE employee SET active=false WHERE site='C' AND member_id='C-M'")
    api(CONFIRM, c, denied, 401)
    lab.sql("UPDATE employee SET active=true WHERE site='C' AND member_id='C-M'")
    api(CONFIRM, c, denied, 401)
    c = lab.login("C-M")
    assert api(STATUS, c) == EMPTY
    print(
        "C01 three sites initially empty; C03 invalid input; C04 tamper, site and session binding OK",
        flush=True,
    )

    choices = [proposed(lab, c, body) for _ in range(2)]
    assert choices[0] != choices[1]
    # Inject a late database failure on this disposable database only.
    lab.sql("""
        ALTER TABLE catalog_assignment ADD CONSTRAINT trial_no_insert CHECK (false);
    """)
    try:
        api(CONFIRM, c, choices[0], (409, 500))
        assert api(STATUS, c) == EMPTY
        assert (
            lab.sql("""
            SELECT (SELECT count(*) FROM catalog_group)
                 + (SELECT count(*) FROM catalog_fault_type)
                 + (SELECT count(*) FROM equipment)
                 + (SELECT count(*) FROM employee WHERE id IN ('NV01','NV02'))
                 + (SELECT count(*) FROM catalog_import_preview WHERE confirmed_ms IS NOT NULL)
        """)
            == "0"
        )
    finally:
        lab.sql("ALTER TABLE catalog_assignment DROP CONSTRAINT trial_no_insert")
    responses = parallel(lambda i: api(CONFIRM, c, choices[i], (200, 409)))
    assert responses.count(DONE) == 1 and sum("code" in x for x in responses) == 1
    receipt = choices[responses.index(DONE)]
    assert api(CONFIRM, c, receipt) == DONE
    api(CONFIRM, c, dict(receipt, tables=changed["tables"]), 409)
    api(CONFIRM, b, receipt, 404)
    assert api(STATUS, c) == DONE
    api(PREVIEW, c, body, 400)
    assert api(STATUS, a) == api(STATUS, b) == EMPTY
    assert lab.sql("SELECT count(*) FROM account") == "6"
    assert lab.sql("SELECT count(*) FROM member") == "6"
    assert lab.sql("SELECT count(*) FROM employee WHERE site='C'") == "4"
    assert (
        lab.sql("SELECT count(*) FROM equipment WHERE site='C' AND code='001'") == "1"
    )
    assert lab.sql("SELECT count(*) FROM catalog_assignment WHERE site='C'") == "2"
    assert lab.sql("SELECT count(*) FROM catalog_fault_type WHERE site='C'") == "1"
    assert lab.sql("SELECT count(*) FROM catalog_group WHERE site='C'") == "1"
    assert lab.sql("SELECT count(*) FROM catalog_equipment WHERE site='C'") == "2"
    assert lab.sql("SELECT count(*) FROM organization") == "2"
    assert lab.sql("SELECT count(*) FROM site") == "3"
    lab.shutdown()
    lab.boot_import(seed=False)
    c = lab.login("C-M")
    assert api(STATUS, c) == DONE and api(CONFIRM, c, receipt) == DONE
    assert lab.call("equipment", c)["items"][0]["code"] == "001"
    assert lab.sql("SELECT count(*) FROM account") == "6"
    print(
        "C04 concurrent previews exactly one commit; C01 restart, isolated records, no accounts created OK",
        flush=True,
    )

    operator = create(lab, "C", "NV01")
    restricted(lab, operator, body, receipt)
    assert lab.call("equipment", operator)["items"] == []
    lab.clock(start)
    assert [row["code"] for row in lab.call("equipment", operator)["items"]] == ["001"]
    qr = api("qr", c, {"equipment": "001"})
    assert api("lookup", operator, qr)["code"] == "001"
    # A distinct workbook for A uses A's pre-approved technician.
    tables = deepcopy(body["tables"])
    tables[2][0][0] = "NV03"
    tables[4] = []
    tech_body = {"tables": parse(generate(tables))}
    sent = proposed(lab, a, tech_body)
    assert api(CONFIRM, a, sent)["counts"] == [1, 1, 2, 2, 0]
    tech = create(lab, "A", "NV03")
    assert api("session", tech)["role"] == "TECH"
    restricted(lab, tech, tech_body, sent)
    api("lookup", tech, qr, 404)
    print(
        "C05 independent account provisioning, timed equipment and QR, admin/operator/technician denied OK",
        flush=True,
    )

    # Separate sessions for the same manager may replay a completed write only.
    both = proposed(lab, b, body)
    assert parallel(lambda _: api(CONFIRM, b, both)) == [DONE, DONE]
    lab.clock(start - 1 + DAY - 1)
    fresh = lab.login("C-M")
    assert api(CONFIRM, fresh, receipt) == DONE
    lab.clock(start - 1 + DAY)
    api(CONFIRM, fresh, receipt, 409)
    assert api(STATUS, fresh) == DONE
    assert lab.sql("SELECT count(*) FROM equipment") == "6"
    lab.clock(ms("2026-12-05T00:00:00Z"))
    assert lab.call("equipment", lab.login("C-NV01"))["items"] == []
    assert [
        row["code"] for row in lab.call("equipment", create(lab, "C", "NV02"))["items"]
    ] == ["001"]
    print(
        "C04 identical concurrent submissions, retry at 24h -1/0 ms, adjacent intervals OK",
        flush=True,
    )
