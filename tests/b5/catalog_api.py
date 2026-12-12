"""Run the C02 and pre-transfer C09 checks against an isolated B5 Trial."""

import re
import secrets
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier

APP = Path(__file__).resolve().parents[2] / "platform" / "b3"


def rejected(lab, statement, error):
    try:
        lab.sql(statement)
    except RuntimeError as failure:
        assert error in str(failure)
    else:
        raise AssertionError("Expected PostgreSQL to reject the change")


def equipment_rows(lab):
    return lab.sql("SELECT json_agg(e ORDER BY site,id) FROM equipment e")


def catalog_installed(lab):
    return lab.sql("SELECT to_regclass('equipment_qr') IS NOT NULL") == "t"


def parallel(work):
    barrier = Barrier(2)

    def start(index):
        barrier.wait(5)
        return work(index)

    with ThreadPoolExecutor(2) as pool:
        return list(pool.map(start, range(2)))


def migration(lab, manager):
    upgrade = (APP / "catalog.sql").read_text(encoding="utf8")
    downgrade = (APP / "catalog_rollback.sql").read_text(encoding="utf8")
    assert not catalog_installed(lab)
    lab.v2("qr", manager, {"equipment": "X"}, 404)
    unknown = {"code": "V2:" + secrets.token_hex(16)}
    lab.v2("lookup", manager, unknown, 404)
    baseline = equipment_rows(lab)
    ledger = lab.snapshot()

    for conflicting_code, error in (
        ("' xn-01 '", "CATALOG_DUPLICATE_CODE"),
        ("E' \\t\\n '", "CATALOG_BLANK_CODE"),
    ):
        lab.sql(
            f"INSERT INTO equipment VALUES ('A','INVALID',{conflicting_code},'RETIRED')"
        )
        unchanged = equipment_rows(lab)
        rejected(lab, upgrade, error)
        assert equipment_rows(lab) == unchanged
        assert not catalog_installed(lab)
        assert (
            lab.sql("SELECT to_regprocedure('catalog_equipment_code(text)') IS NULL")
            == "t"
        )
        lab.sql("DELETE FROM equipment WHERE site='A' AND id='INVALID'")

    assert equipment_rows(lab) == baseline
    lab.sql(upgrade)
    assert catalog_installed(lab) and equipment_rows(lab) == baseline
    lab.sql(
        "INSERT INTO equipment VALUES "
        "('A','ZERO','0007','ACTIVE'),('B','BONLY','0007','TRANSFERRED'),"
        "('A','RETIRED','R-01','RETIRED'),('B','ACTIVE-B','R-01','ACTIVE')"
    )
    assert lab.sql("SELECT code FROM equipment WHERE site='A' AND id='ZERO'") == "0007"
    rejected(
        lab,
        "UPDATE equipment SET code='xn-01' WHERE site='A' AND id='ZERO'",
        "equipment_site_normalized_code_idx",
    )
    rejected(
        lab,
        "INSERT INTO equipment VALUES ('A','NEW',E' \\tr-01\\n ','ACTIVE')",
        "equipment_site_normalized_code_idx",
    )
    rejected(
        lab,
        "INSERT INTO equipment VALUES ('A','BLANK',U&'\\00A0\\2003','ACTIVE')",
        "equipment_code_nonblank",
    )
    assert (
        lab.sql("SELECT catalog_equipment_code(U&'\\00A0\\0111-07\\2003')")
        == "\u0110-07"
    )

    def insert(index):
        code = (" RACE-08", "race-08 ")[index]
        try:
            lab.sql(
                f"BEGIN; SELECT pg_sleep(0.4); INSERT INTO equipment VALUES ('A','RACE-{index}','{code}','ACTIVE'); "
                "SELECT pg_sleep(0.6); COMMIT"
            )
        except RuntimeError as failure:
            assert "equipment_site_normalized_code_idx" in str(failure)
            return "duplicate"
        return "written"

    assert sorted(parallel(insert)) == ["duplicate", "written"]
    assert (
        lab.sql(
            "SELECT count(*) FROM equipment WHERE site='A' AND catalog_equipment_code(code)='RACE-08'"
        )
        == "1"
    )
    assert lab.snapshot() == ledger
    upgraded = equipment_rows(lab)
    lab.sql(downgrade)
    assert not catalog_installed(lab) and equipment_rows(lab) == upgraded
    lab.sql(
        "BEGIN; INSERT INTO equipment VALUES ('A','SCRATCH','xn-01','ACTIVE'); ROLLBACK"
    )
    lab.v2("qr", manager, {"equipment": "X"}, 404)
    assert lab.v2("session", manager)["role"] == "MANAGER"
    lab.sql(upgrade)
    assert (
        catalog_installed(lab)
        and equipment_rows(lab) == upgraded
        and lab.snapshot() == ledger
    )
    print(
        "C02 PostgreSQL rejects old conflicts, blank codes and concurrent duplicates, preserves data through rollback",
        flush=True,
    )
    return unknown


def qr_lookup(lab, manager, unknown, start, other):
    issue = {"equipment": "X"}
    operator = lab.login("A-O")
    unassigned = lab.login("A-O2")
    technician = lab.login("A-T")
    different_technician = lab.login("A-T2")
    admin = lab.login("A-D")
    foreign_manager = lab.login("B-M")
    foreign_operator = lab.login("B-O")

    for token in (operator, technician, admin):
        lab.v2("qr", token, issue, 403)
    lab.v2("qr", body=issue, status=401)
    lab.v2("qr", manager, {"equipment": "RETIRED"}, 404)
    lab.v2("qr", manager, {"equipment": "BONLY"}, 404)
    lab.v2("qr", manager, {"equipment": "X", "site": "B"}, 400)
    assert lab.sql("SELECT count(*) FROM equipment_qr") == "0"
    copies = parallel(lambda _index: lab.v2("qr", manager, issue))
    label = copies[0]
    foreign = lab.v2("qr", foreign_manager, issue)
    assert label == copies[1] and set(label) == {"code"} and label != foreign
    assert re.fullmatch(r"V2:[0-9a-f]{32}", label["code"])
    assert lab.sql("SELECT count(*) FROM equipment_qr") == "2"

    result = {"id": "X", "code": "XN-01", "lifecycle": "ACTIVE"}
    for token in (manager, operator, technician):
        assert lab.v2("lookup", token, label) == result
    for token in (
        foreign_manager,
        foreign_operator,
        unassigned,
        different_technician,
        other,
    ):
        assert lab.v2("lookup", token, label, 404)["code"] == "NOT_FOUND"
    assert lab.v2("lookup", foreign_manager, foreign) == result
    assert lab.v2("lookup", manager, foreign, 404)["code"] == "NOT_FOUND"
    assert lab.v2("lookup", manager, unknown, 404)["code"] == "NOT_FOUND"
    lab.v2("lookup", admin, label, 403)
    lab.v2("lookup", body=label, status=401)
    for invalid in (
        "https://example.invalid/X",
        label["code"].upper(),
        label["code"] + "\n",
        7,
    ):
        lab.v2("lookup", manager, {"code": invalid}, 400)

    lab.v2(
        "grants",
        manager,
        {
            "member": "A-O2",
            "equipment": "X",
            "startMs": start + 1,
            "endMs": start + 3,
            "reason": "Cover shift",
        },
        201,
    )
    lab.v2("lookup", unassigned, label, 404)
    lab.clock(start + 1)
    assert lab.v2("lookup", unassigned, label) == result
    lab.clock(start + 3)
    lab.v2("lookup", unassigned, label, 404)
    lab.clock(start + 8 * 3600000)
    lab.v2("lookup", operator, label, 401)
    lab.v2("qr", manager, issue, 401)
    print(
        "C09 API QR issuance and scoped lookup, including expired session and temporary assignment boundaries",
        flush=True,
    )
    return {label["code"], foreign["code"], unknown["code"]}


def verify(lab):
    """Receive a B5-migrated Trial and leave it running with catalog SQL installed."""
    lab.identity()
    login = lab.v2(
        "login",
        body={"site": "A", "username": "A-M", "password": lab.accounts["A-M"]},
    )
    manager = login["token"]
    lab.tokens.add(manager)
    start = login["expiresAt"] - 8 * 3600000
    # An actual existing ticket makes migration and rollback preservation observable.
    actor = lab.login("A-O")
    ticket = lab.call(
        "repairs",
        actor,
        {"equipmentId": "X", "description": "QR fixture"},
        "qr-report",
        201,
    )
    lab.call(
        f"repairs/{ticket['id']}/assign",
        manager,
        {"version": 1, "assignee": "A-T"},
        "qr-assign",
    )
    before_lookup = lab.snapshot()
    unknown = migration(lab, manager)
    unrelated = lab.login("B-T")
    labels = qr_lookup(lab, manager, unknown, start, unrelated)
    assert lab.snapshot() == before_lookup
    return labels
