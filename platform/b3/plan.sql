BEGIN;

CREATE TABLE repair_plan (
    site text NOT NULL,
    repair_id text NOT NULL,
    kind text NOT NULL CHECK (kind IN ('PLANNED', 'BREAKDOWN')),
    base_due_ms bigint CHECK (base_due_ms BETWEEN 1 AND 8640000000000000),
    revision integer NOT NULL CHECK (revision > 0),
    PRIMARY KEY (site, repair_id),
    FOREIGN KEY (site, repair_id) REFERENCES repair(site, id),
    CHECK (kind <> 'PLANNED' OR base_due_ms IS NOT NULL)
);

CREATE TABLE repair_plan_event (
    id text PRIMARY KEY CHECK (id ~ '^[0-9a-f]{32}$'),
    site text NOT NULL,
    repair_id text NOT NULL,
    action text NOT NULL CHECK (action IN ('CREATE', 'CONVERT', 'EXTEND')),
    actor text NOT NULL,
    at_ms bigint NOT NULL CHECK (at_ms BETWEEN 1 AND 8640000000000000),
    reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 500),
    kind text NOT NULL CHECK (kind IN ('PLANNED', 'BREAKDOWN')),
    previous_ms bigint CHECK (previous_ms BETWEEN 1 AND 8640000000000000),
    due_ms bigint CHECK (due_ms BETWEEN 1 AND 8640000000000000),
    revision integer NOT NULL CHECK (revision > 0),
    sequence integer CHECK (sequence > 0),
    extension_id text,
    UNIQUE (site, repair_id, revision),
    FOREIGN KEY (site, repair_id) REFERENCES repair_plan(site, repair_id),
    FOREIGN KEY (site, actor) REFERENCES member(site, id),
    CHECK (action = 'EXTEND' OR (extension_id IS NULL AND sequence IS NULL))
);

CREATE TABLE repair_plan_request (
    site text NOT NULL,
    actor text NOT NULL,
    request_key text NOT NULL CHECK (request_key ~ '^[A-Za-z0-9_-]{1,80}$'),
    fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
    repair_id text NOT NULL,
    revision integer NOT NULL,
    retry_until_ms bigint NOT NULL,
    PRIMARY KEY (site, actor, request_key),
    FOREIGN KEY (site, actor) REFERENCES member(site, id),
    FOREIGN KEY (site, repair_id, revision) REFERENCES repair_plan_event(site, repair_id, revision)
);

COMMIT;
