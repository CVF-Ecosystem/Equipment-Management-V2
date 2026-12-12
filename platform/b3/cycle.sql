BEGIN;

CREATE TABLE maintenance_cycle (
    site text NOT NULL,
    id text NOT NULL CHECK (id ~ '^[0-9a-f]{32}$'),
    equipment text NOT NULL,
    system text NOT NULL CHECK (char_length(system) BETWEEN 1 AND 60),
    kind text NOT NULL CHECK (kind IN ('SERVICE', 'OVERHAUL')),
    job text NOT NULL CHECK (char_length(job) BETWEEN 1 AND 60),
    months integer CHECK (months BETWEEN 1 AND 1200),
    hours numeric(12,2) CHECK (hours > 0 AND hours <= 1000000000),
    completed date NOT NULL,
    completed_meter numeric(12,2) CHECK (completed_meter BETWEEN 0 AND 1000000000),
    current_meter numeric(12,2) CHECK (current_meter BETWEEN 0 AND 1000000000),
    confirmed_meter numeric(12,2) CHECK (confirmed_meter BETWEEN 0 AND 1000000000),
    confirmed_elapsed numeric(12,2) CHECK (confirmed_elapsed BETWEEN 0 AND 1000000000),
    meter_review boolean NOT NULL,
    revision integer NOT NULL CHECK (revision > 0),
    repair_id text,
    PRIMARY KEY (site, id),
    UNIQUE (site, equipment, system, kind),
    UNIQUE (site, repair_id),
    FOREIGN KEY (site, equipment) REFERENCES equipment(site, id),
    FOREIGN KEY (site, repair_id) REFERENCES repair(site, id),
    CHECK (num_nonnulls(months, hours) >= 1),
    CHECK (num_nonnulls(confirmed_meter, confirmed_elapsed) <> 1)
);

CREATE TABLE maintenance_cycle_link (
    site text NOT NULL,
    repair_id text NOT NULL,
    cycle_id text NOT NULL,
    PRIMARY KEY (site, repair_id),
    FOREIGN KEY (site, repair_id) REFERENCES repair(site, id),
    FOREIGN KEY (site, cycle_id) REFERENCES maintenance_cycle(site, id)
);

CREATE TABLE maintenance_cycle_event (
    site text NOT NULL,
    cycle_id text NOT NULL,
    revision integer NOT NULL CHECK (revision > 0),
    action text NOT NULL CHECK (action IN ('CREATE', 'ADJUST', 'READ', 'CONFIRM', 'LINK', 'COMPLETE')),
    actor text NOT NULL,
    at_ms bigint NOT NULL CHECK (at_ms > 0),
    reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 500),
    data jsonb NOT NULL,
    PRIMARY KEY (site, cycle_id, revision),
    FOREIGN KEY (site, actor) REFERENCES member(site, id),
    FOREIGN KEY (site, cycle_id) REFERENCES maintenance_cycle(site, id)
);

CREATE TABLE maintenance_cycle_request (
    site text NOT NULL,
    actor text NOT NULL,
    request_key text NOT NULL CHECK (request_key ~ '^[A-Za-z0-9_-]{1,80}$'),
    fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
    cycle_id text NOT NULL,
    revision integer NOT NULL,
    retry_until_ms bigint NOT NULL,
    PRIMARY KEY (site, actor, request_key),
    FOREIGN KEY (site, actor) REFERENCES member(site, id),
    FOREIGN KEY (site, cycle_id, revision) REFERENCES maintenance_cycle_event(site, cycle_id, revision)
);

COMMIT;
