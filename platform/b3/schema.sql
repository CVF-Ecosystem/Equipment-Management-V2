CREATE TABLE member (
    site text NOT NULL CHECK (site IN ('A', 'B')),
    id text NOT NULL,
    role text NOT NULL CHECK (role IN ('OPERATOR', 'MANAGER', 'TECH')),
    active boolean NOT NULL DEFAULT true,
    PRIMARY KEY (site, id)
);

CREATE TABLE equipment (
    site text NOT NULL CHECK (site IN ('A', 'B')),
    id text NOT NULL,
    code text NOT NULL,
    lifecycle text NOT NULL CHECK (lifecycle IN ('ACTIVE', 'TRANSFERRED', 'RETIRED')),
    PRIMARY KEY (site, id)
);

CREATE TABLE operator_equipment (
    site text NOT NULL,
    actor text NOT NULL,
    equipment text NOT NULL,
    PRIMARY KEY (site, actor, equipment),
    FOREIGN KEY (site, actor) REFERENCES member(site, id),
    FOREIGN KEY (site, equipment) REFERENCES equipment(site, id)
);

CREATE TABLE repair (
    site text NOT NULL,
    id text NOT NULL CHECK (id ~ '^[0-9a-f]{32}$'),
    equipment text NOT NULL,
    reporter text NOT NULL,
    assignee text,
    description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 500),
    state text NOT NULL,
    version integer NOT NULL,
    opened_ms bigint NOT NULL,
    work text CHECK (char_length(work) BETWEEN 1 AND 500),
    closed_ms bigint,
    PRIMARY KEY (site, id),
    FOREIGN KEY (site, equipment) REFERENCES equipment(site, id),
    FOREIGN KEY (site, reporter) REFERENCES member(site, id),
    FOREIGN KEY (site, assignee) REFERENCES member(site, id),
    CHECK (
        (state = 'REPORTED' AND version = 1 AND assignee IS NULL AND work IS NULL AND closed_ms IS NULL)
        OR (state = 'ASSIGNED' AND version = 2 AND assignee IS NOT NULL AND work IS NULL AND closed_ms IS NULL)
        OR (state = 'CLOSED' AND version = 3 AND assignee IS NOT NULL AND work IS NOT NULL AND closed_ms IS NOT NULL)
    )
);

CREATE TABLE photo (
    site text NOT NULL,
    id text NOT NULL CHECK (id ~ '^[0-9a-f]{32}$'),
    owner text NOT NULL,
    digest text NOT NULL CHECK (digest ~ '^[0-9a-f]{64}$'),
    repair_id text,
    retry_until_ms bigint NOT NULL,
    PRIMARY KEY (site, id),
    UNIQUE (site, id, owner),
    FOREIGN KEY (site, owner) REFERENCES member(site, id),
    FOREIGN KEY (site, repair_id) REFERENCES repair(site, id)
);

CREATE TABLE event (
    site text NOT NULL,
    repair_id text NOT NULL,
    version integer NOT NULL,
    actor text NOT NULL,
    action text NOT NULL,
    occurred_ms bigint NOT NULL,
    request_id text NOT NULL,
    PRIMARY KEY (site, repair_id, version),
    FOREIGN KEY (site, repair_id) REFERENCES repair(site, id),
    FOREIGN KEY (site, actor) REFERENCES member(site, id),
    CHECK ((version = 1 AND action = 'REPORT') OR (version = 2 AND action = 'ASSIGN') OR (version = 3 AND action = 'CLOSE'))
);

CREATE TABLE request_result (
    site text NOT NULL,
    actor text NOT NULL,
    operation text NOT NULL,
    request_key text NOT NULL CHECK (request_key ~ '^[A-Za-z0-9_-]{1,80}$'),
    fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
    repair_id text,
    version integer,
    photo_id text,
    response jsonb NOT NULL,
    retry_until_ms bigint NOT NULL,
    PRIMARY KEY (site, actor, operation, request_key),
    FOREIGN KEY (site, actor) REFERENCES member(site, id),
    FOREIGN KEY (site, repair_id, version) REFERENCES event(site, repair_id, version),
    FOREIGN KEY (site, photo_id, actor) REFERENCES photo(site, id, owner),
    CHECK (
        (operation = 'photo' AND photo_id IS NOT NULL AND repair_id IS NULL AND version IS NULL)
        OR (operation IN ('report', 'assign', 'close') AND photo_id IS NULL AND repair_id IS NOT NULL AND version IS NOT NULL)
    )
);

CREATE INDEX repair_history_idx ON repair(site, equipment, opened_ms DESC, id);
CREATE INDEX repair_assignee_idx ON repair(site, assignee, equipment);
CREATE INDEX equipment_page_idx ON equipment(site, code, id);

INSERT INTO member(site, id, role) VALUES
    ('A', 'A-O', 'OPERATOR'), ('A', 'A-M', 'MANAGER'), ('A', 'A-T', 'TECH'),
    ('B', 'B-O', 'OPERATOR'), ('B', 'B-M', 'MANAGER'), ('B', 'B-T', 'TECH');
INSERT INTO equipment(site, id, code, lifecycle) VALUES
    ('A', 'X', 'XN-01', 'ACTIVE'), ('B', 'X', 'XN-01', 'ACTIVE');
INSERT INTO operator_equipment(site, actor, equipment) VALUES
    ('A', 'A-O', 'X'), ('B', 'B-O', 'X');
