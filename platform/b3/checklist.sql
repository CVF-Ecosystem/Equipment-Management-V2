BEGIN;

-- W01 to W06. Install after usable_cycle.sql and input.sql. Adds to the existing data, removes none.
LOCK TABLE life_period IN ACCESS SHARE MODE;
LOCK TABLE maintenance_cycle_event IN ACCESS EXCLUSIVE MODE;

-- W05. A confirmed meter replacement sends the hour schedules of a vehicle back for confirmation.
DO $$
DECLARE old_constraint text;
BEGIN
    SELECT conname INTO STRICT old_constraint FROM pg_constraint
        WHERE conrelid = 'maintenance_cycle_event'::regclass AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%TRANSFER_IN%';
    EXECUTE format('ALTER TABLE maintenance_cycle_event DROP CONSTRAINT %I', old_constraint);
END $$;
ALTER TABLE maintenance_cycle_event ADD CONSTRAINT maintenance_cycle_event_action_check
    CHECK (action IN ('CREATE', 'ADJUST', 'READ', 'CONFIRM', 'LINK', 'COMPLETE', 'TRANSFER_IN', 'METER_CHANGE'));

-- W02. One form for all vehicles of a site. A published version never changes.
CREATE TABLE checklist_form (
    site text NOT NULL REFERENCES site(id),
    version integer NOT NULL CHECK (version > 0),
    effective_ms bigint NOT NULL,
    publisher text NOT NULL,
    reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 500),
    questions jsonb NOT NULL,
    PRIMARY KEY (site, version),
    FOREIGN KEY (site, publisher) REFERENCES member(site, id)
);

-- W03. One book for one vehicle during one stay at a site. state is the calculated periods after the entry
-- numbered seq; the columns after it are what the overview and the schedules need without reading it.
CREATE TABLE checklist_book (
    site text NOT NULL,
    id text NOT NULL CHECK (id ~ '^[0-9a-f]{32}$'),
    equipment text NOT NULL,
    stay_ms bigint NOT NULL CHECK (stay_ms >= 0),
    seq integer NOT NULL DEFAULT 0 CHECK (seq >= 0),
    state bytea,
    conflicts integer NOT NULL DEFAULT 0,
    meter boolean NOT NULL DEFAULT false,
    marks integer NOT NULL DEFAULT 0,
    proposals integer NOT NULL DEFAULT 0,
    review boolean GENERATED ALWAYS AS (conflicts > 0 OR meter OR marks > 0 OR proposals > 0) STORED,
    latest_day text,
    latest_value text,
    PRIMARY KEY (site, id),
    UNIQUE (site, equipment, stay_ms),
    FOREIGN KEY (site, equipment) REFERENCES equipment(site, id)
);
-- The state is JSON text the application has already compressed; compressing it again only costs time.
ALTER TABLE checklist_book ALTER COLUMN state SET STORAGE EXTERNAL;

-- W03. The source of truth: what was submitted, marked and decided, numbered within the book.
CREATE TABLE checklist_entry (
    site text NOT NULL,
    book text NOT NULL,
    seq integer NOT NULL CHECK (seq > 0),
    kind text NOT NULL CHECK (kind IN ('SUBMISSION', 'MARK', 'RESOLVE', 'METER', 'LOCK', 'DECIDE')),
    actor text NOT NULL,
    recorded_ms bigint NOT NULL,
    submission text CHECK (submission ~ '^[0-9a-f]{32}$'),
    at_ms bigint,
    reading text,
    data jsonb NOT NULL,
    PRIMARY KEY (site, book, seq),
    UNIQUE (submission),
    FOREIGN KEY (site, book) REFERENCES checklist_book(site, id),
    FOREIGN KEY (site, actor) REFERENCES member(site, id),
    CHECK ((kind = 'SUBMISSION') = (submission IS NOT NULL AND at_ms IS NOT NULL)),
    CHECK (reading IS NULL OR kind = 'SUBMISSION')
);
CREATE INDEX checklist_entry_time_idx ON checklist_entry(site, book, at_ms, submission) WHERE submission IS NOT NULL;
CREATE INDEX checklist_entry_reading_idx ON checklist_entry(site, book, reading) WHERE reading IS NOT NULL;

-- The answer to a write, returned again for the same key and content. It does not expire.
CREATE TABLE checklist_request (
    site text NOT NULL,
    actor text NOT NULL,
    request_key text NOT NULL CHECK (request_key ~ '^[A-Za-z0-9_-]{1,80}$'),
    fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
    response jsonb NOT NULL,
    PRIMARY KEY (site, actor, request_key),
    FOREIGN KEY (site, actor) REFERENCES member(site, id)
);

CREATE FUNCTION checklist_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'CHECKLIST_APPEND_ONLY';
END
$$;
CREATE TRIGGER checklist_entry_append_only BEFORE UPDATE OR DELETE ON checklist_entry
    FOR EACH ROW EXECUTE FUNCTION checklist_append_only();
CREATE TRIGGER checklist_form_append_only BEFORE UPDATE OR DELETE ON checklist_form
    FOR EACH ROW EXECUTE FUNCTION checklist_append_only();

COMMIT;
