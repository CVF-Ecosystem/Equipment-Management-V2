BEGIN;

CREATE TABLE maintenance_template (
    site text NOT NULL,
    id text NOT NULL CHECK (id ~ '^[0-9a-f]{32}$'),
    group_code text NOT NULL,
    system text NOT NULL CHECK (char_length(system) BETWEEN 1 AND 60),
    kind text NOT NULL CHECK (kind IN ('SERVICE', 'OVERHAUL')),
    job text NOT NULL CHECK (char_length(job) BETWEEN 1 AND 60),
    months integer CHECK (months BETWEEN 1 AND 1200),
    hours numeric(12,2) CHECK (hours > 0 AND hours <= 1000000000),
    revision integer NOT NULL CHECK (revision > 0),
    PRIMARY KEY (site, id),
    UNIQUE (site, group_code, system, kind),
    FOREIGN KEY (site, group_code) REFERENCES catalog_group(site, code),
    CHECK (num_nonnulls(months, hours) >= 1)
);

CREATE TABLE maintenance_template_event (
    site text NOT NULL,
    template_id text NOT NULL,
    revision integer NOT NULL CHECK (revision > 0),
    actor text NOT NULL,
    at_ms bigint NOT NULL CHECK (at_ms > 0),
    reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 500),
    job text NOT NULL,
    months integer,
    hours numeric(12,2),
    PRIMARY KEY (site, template_id, revision),
    FOREIGN KEY (site, template_id) REFERENCES maintenance_template(site, id),
    FOREIGN KEY (site, actor) REFERENCES member(site, id)
);

CREATE TABLE maintenance_batch_preview (
    site text NOT NULL,
    id text NOT NULL CHECK (id ~ '^[0-9a-f]{32}$'),
    actor text NOT NULL,
    session_hash text NOT NULL CHECK (session_hash ~ '^[0-9a-f]{64}$'),
    template_id text NOT NULL,
    revision integer NOT NULL,
    fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
    targets jsonb NOT NULL CHECK (jsonb_typeof(targets) = 'array'),
    expires_ms bigint NOT NULL,
    confirmed_ms bigint,
    PRIMARY KEY (site, id),
    FOREIGN KEY (site, template_id, revision) REFERENCES maintenance_template_event(site, template_id, revision),
    FOREIGN KEY (site, actor) REFERENCES member(site, id)
);

CREATE TABLE maintenance_batch_request (
    site text NOT NULL,
    actor text NOT NULL,
    request_key text NOT NULL CHECK (request_key ~ '^[A-Za-z0-9_-]{1,80}$'),
    action text NOT NULL CHECK (action IN ('SAVE', 'CONFIRM')),
    fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
    response jsonb NOT NULL,
    retry_until_ms bigint NOT NULL,
    PRIMARY KEY (site, actor, request_key),
    FOREIGN KEY (site, actor) REFERENCES member(site, id)
);

COMMIT;
