"""B2 synthetic snapshot checks. No migration or authorization decisions."""

import hashlib
import json
from contextlib import contextmanager
from datetime import datetime, timedelta


@contextmanager
def comparison(db):
    db.execute("SAVEPOINT h2_compare")
    try:
        yield
    except BaseException:
        db.execute("ROLLBACK TO h2_compare")
        raise
    finally:
        db.execute("RELEASE h2_compare")


def instant(value):
    if value is None:
        return None
    time = datetime.fromisoformat(value)
    if time.utcoffset() != timedelta(hours=7):
        raise ValueError("EXPECTED_LOCAL_OFFSET")
    return int(time.timestamp() * 1000)


def location(db, asset_id, at_ms):
    return db.execute(
        """SELECT a.source_site,a.site,v.equipment FROM h2_assignment a
        JOIN h2_asset v ON v.asset_id=a.asset_id AND v.site=a.site
        WHERE a.asset_id=? AND a.valid_from_ms<=?
        AND (a.valid_to_ms IS NULL OR ?<a.valid_to_ms)""",
        (asset_id, at_ms, at_ms),
    ).fetchone()


def record_snapshot(db, copies, site, ticket, version):
    """Compare all origin copies of one source revision before recording any.
    Caller supplies an existing local event. No edits to local tickets or events.
    """
    if not copies:
        raise ValueError("EMPTY")
    source = copies[0][0]
    key = (source["repair_id"], source["revision"])
    for row, origin in copies:
        if any((r["repair_id"], r["revision"]) != key for r in (row, origin)):
            raise ValueError("KEY_CONFLICT")
        if row != source:
            raise ValueError("CONTENT_CONFLICT")
    data = json.dumps(
        source, sort_keys=True, ensure_ascii=False, separators=(",", ":")
    ).encode()
    digest = hashlib.sha256(data).hexdigest()
    mapping = (
        source["asset_id"],
        source["site_id"],
        instant(source["start_at"]),
        site,
        ticket,
    )
    with comparison(db):
        prev = db.execute(
            "SELECT asset_id,source_site,opened_ms,site,ticket FROM h2_ticket WHERE source_id=?",
            (key[0],),
        ).fetchone()
        if prev is None:
            db.execute("INSERT INTO h2_ticket VALUES (?,?,?,?,?,?)", (key[0], *mapping))
        elif tuple(prev) != mapping:
            raise ValueError("TARGET_CONFLICT")
        prev = db.execute(
            "SELECT content_sha256,local_version FROM h2_revision WHERE source_id=? AND source_revision=?",
            key,
        ).fetchone()
        if prev is None:
            db.execute(
                "INSERT INTO h2_revision VALUES (?,?,?,?,?,?)",
                (*key, site, ticket, version, digest),
            )
        elif prev[0] != digest:
            raise ValueError("CONTENT_CONFLICT")
        elif prev[1] != version:
            raise ValueError("REVISION_CONFLICT")
        for _, origin in copies:
            identity = origin["store"], origin["source_key"]
            details = origin["source_year"], origin["batch"], *key
            old = db.execute(
                "SELECT source_year,batch,source_id,source_revision FROM h2_origin WHERE store=? AND source_key=?",
                identity,
            ).fetchone()
            if old is None:
                db.execute(
                    "INSERT INTO h2_origin VALUES (?,?,?,?,?,?)", (*identity, *details)
                )
            elif tuple(old) != details:
                raise ValueError("ORIGIN_CONFLICT")
