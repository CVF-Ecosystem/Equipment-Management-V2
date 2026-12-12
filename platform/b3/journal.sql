BEGIN;

CREATE TABLE repair_note (
    sequence_no bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    site text NOT NULL,
    id text NOT NULL CHECK (id ~ '^[0-9a-f]{32}$'),
    repair_id text NOT NULL,
    actor text NOT NULL,
    at_ms bigint NOT NULL CHECK (at_ms BETWEEN 1 AND 9007199254740991),
    text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 500),
    request_key text NOT NULL CHECK (request_key ~ '^[A-Za-z0-9_-]{1,80}$'),
    UNIQUE (site, id),
    UNIQUE (site, actor, request_key),
    FOREIGN KEY (site, repair_id) REFERENCES repair(site, id),
    FOREIGN KEY (site, actor) REFERENCES member(site, id)
);

CREATE INDEX repair_note_history_idx ON repair_note(site, repair_id, at_ms, sequence_no);

COMMIT;
