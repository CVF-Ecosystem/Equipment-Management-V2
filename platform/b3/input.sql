BEGIN;

-- S08 to S12. Install after import.sql. Adds to the existing data, removes none.
CREATE TABLE employee_approval (
    request_id text PRIMARY KEY,
    site text NOT NULL,
    code text NOT NULL,
    role text NOT NULL CHECK (role IN ('OPERATOR', 'TECH')),
    actor text NOT NULL,
    occurred_ms bigint NOT NULL,
    FOREIGN KEY (site, code) REFERENCES catalog_approved_employee(site, code),
    FOREIGN KEY (site, actor) REFERENCES member(site, id)
);

CREATE INDEX photo_repair_idx ON photo(site, repair_id) WHERE repair_id IS NOT NULL;
CREATE INDEX photo_unattached_idx ON photo(site, owner) WHERE repair_id IS NULL;
CREATE INDEX repair_reporter_idx ON repair(site, reporter, opened_ms DESC, id);

COMMIT;
