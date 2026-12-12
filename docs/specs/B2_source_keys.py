"""Source-only joins for a single prevalidated H2 draft.2 snapshot."""

from docs.specs.B2_mapping import instant


def index(rows, *fields):
    result = {}
    for row in rows:
        key = tuple(row[field] for field in fields)
        if key in result:
            raise ValueError("DUPLICATE_KEY")
        result[key] = row
    return result


def event_site(assignments, row):
    at = instant(row["at"])
    sites = [
        a["site_id"]
        for a in assignments
        if a["asset_id"] == row["asset_id"]
        and instant(a["valid_from"]) <= at
        and (a["valid_to"] is None or at < instant(a["valid_to"]))
    ]
    if len(sites) != 1 or ("site_id" in row and row["site_id"] != sites[0]):
        raise ValueError("SITE_AT_EVENT")
    return sites[0]


def source_keys(t):
    """Build locally, exposing no partial result on failure. No V2 writes."""
    repairs = index(t["repair"], "repair_id")
    faults = index(t["fault"], "fault_id")
    links = {}
    for (key,), repair in repairs.items():
        fault = repair["fault_id"]
        if fault is not None and (fault,) not in faults:
            raise ValueError("UNKNOWN_FAULT")
        links[key] = fault

    requests = index(t["request"], "site_id", "operation", "request_key")
    index(t["request"], "repair_id")
    for row in requests.values():
        target = repairs.get((row["repair_id"],))
        if (
            row["operation"] != "CREATE_REPAIR"
            or target is None
            or any(row[k] != target[k] for k in ("asset_id", "site_id"))
        ):
            raise ValueError("REQUEST_TARGET")
        event_site(t["assignment"], row)

    readings = index(t["reading"], "reading_id")
    submissions = index(t["submission"], "submission_id")
    # Event uniqueness is per table, never global across sources or tables.
    events = {}
    for name, field in (("reading", "reading_id"), ("submission", "submission_id")):
        for key, row in index(t[name], "source", "source_key").items():
            events[(name, *key)] = (row[field], event_site(t["assignment"], row))

    questions = index(t["question"], "form_id", "form_version", "question_id")
    answers = index(t["answer"], "submission_id", "question_id")
    resolved = {}
    for (sid,), sub in submissions.items():
        form = sub["form_id"], sub["form_version"]
        expected = {q for f, v, q in questions if (f, v) == form}
        if not expected:
            raise ValueError("UNKNOWN_FORM")
        for q in expected:
            if (sid, q) not in answers:
                raise ValueError("MISSING_ANSWER")
            resolved[(sid, *form, q)] = answers[sid, q]["value"]
    if len(resolved) != len(answers):
        raise ValueError("ORPHAN_ANSWER")
    return {
        "fault": faults,
        "repair_fault": links,
        "request": {key: r["repair_id"] for key, r in requests.items()},
        "reading": readings,
        "event": events,
        "question": questions,
        "submission": submissions,
        "answer": resolved,
    }
