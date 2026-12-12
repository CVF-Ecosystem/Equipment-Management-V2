BEGIN;

CREATE TABLE b5_schema (
    version integer PRIMARY KEY CHECK (version = 1),
    seeded boolean NOT NULL DEFAULT false
);
INSERT INTO b5_schema(version) VALUES (1);

ALTER TABLE member DROP CONSTRAINT member_role_check;
ALTER TABLE member ADD CONSTRAINT member_role_check CHECK (role IN ('OPERATOR', 'MANAGER', 'TECH', 'ACCOUNT_ADMIN'));

CREATE TABLE employee (
    site text NOT NULL CHECK (site IN ('A', 'B')),
    id text NOT NULL,
    member_id text NOT NULL,
    role text NOT NULL CHECK (role IN ('OPERATOR', 'MANAGER', 'TECH', 'ACCOUNT_ADMIN')),
    active boolean NOT NULL DEFAULT true,
    auth_version integer NOT NULL DEFAULT 0 CHECK (auth_version >= 0),
    PRIMARY KEY (site, id),
    UNIQUE (site, member_id),
    UNIQUE (site, id, member_id, role)
);

INSERT INTO employee(site, id, member_id, role)
    SELECT site, 'E-' || id, id, role FROM member;
INSERT INTO employee(site, id, member_id, role) VALUES
    ('A', 'E-A-O2', 'A-O2', 'OPERATOR'), ('A', 'E-A-T2', 'A-T2', 'TECH'),
    ('A', 'E-A-D', 'A-D', 'ACCOUNT_ADMIN'), ('A', 'E-A-N', 'A-N', 'OPERATOR'),
    ('B', 'E-B-O2', 'B-O2', 'OPERATOR'), ('B', 'E-B-T2', 'B-T2', 'TECH'),
    ('B', 'E-B-D', 'B-D', 'ACCOUNT_ADMIN'), ('B', 'E-B-N', 'B-N', 'OPERATOR');

ALTER TABLE member ADD COLUMN employee text;
UPDATE member SET employee = 'E-' || id;
INSERT INTO member(site, id, role, employee)
    SELECT site, member_id, role, id FROM employee
    WHERE member_id IN ('A-O2', 'A-T2', 'A-D', 'B-O2', 'B-T2', 'B-D');
ALTER TABLE member ALTER COLUMN employee SET NOT NULL;
ALTER TABLE member ADD CONSTRAINT member_employee_fk
    FOREIGN KEY (site, employee, id, role) REFERENCES employee(site, id, member_id, role);

CREATE TABLE account (
    site text NOT NULL,
    member text NOT NULL,
    username text NOT NULL CHECK (username ~ '^[A-Za-z0-9_-]{1,80}$'),
    password_salt bytea NOT NULL CHECK (octet_length(password_salt) = 16),
    password_hash bytea NOT NULL CHECK (octet_length(password_hash) = 64),
    PRIMARY KEY (site, member),
    UNIQUE (site, username),
    FOREIGN KEY (site, member) REFERENCES member(site, id)
);

CREATE TABLE identity_session (
    token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
    site text NOT NULL,
    member text NOT NULL,
    employee_version integer NOT NULL CHECK (employee_version >= 0),
    expires_ms bigint NOT NULL,
    revoked_ms bigint,
    FOREIGN KEY (site, member) REFERENCES account(site, member)
);
CREATE INDEX identity_session_member_idx ON identity_session(site, member) WHERE revoked_ms IS NULL;

CREATE FUNCTION b5_employee_deactivation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.auth_version := OLD.auth_version + 1;
    RETURN NEW;
END
$$;
CREATE TRIGGER b5_employee_deactivation BEFORE UPDATE OF active ON employee
    FOR EACH ROW WHEN (OLD.active AND NOT NEW.active) EXECUTE FUNCTION b5_employee_deactivation();

CREATE TABLE equipment_grant (
    site text NOT NULL,
    id text NOT NULL CHECK (id ~ '^[0-9a-f]{32}$'),
    member text NOT NULL,
    equipment text NOT NULL,
    starts_ms bigint NOT NULL,
    ends_ms bigint NOT NULL CHECK (ends_ms > starts_ms),
    reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500 AND btrim(reason) <> ''),
    created_by text NOT NULL,
    created_ms bigint NOT NULL,
    revoked_ms bigint,
    revoked_by text,
    PRIMARY KEY (site, id),
    FOREIGN KEY (site, member) REFERENCES member(site, id),
    FOREIGN KEY (site, equipment) REFERENCES equipment(site, id),
    FOREIGN KEY (site, created_by) REFERENCES member(site, id),
    FOREIGN KEY (site, revoked_by) REFERENCES member(site, id),
    CHECK ((revoked_ms IS NULL) = (revoked_by IS NULL))
);
CREATE INDEX equipment_grant_member_idx ON equipment_grant(site, member, equipment);

CREATE TABLE identity_event (
    request_id text PRIMARY KEY,
    site text NOT NULL,
    actor text NOT NULL,
    target text NOT NULL,
    action text NOT NULL CHECK (action IN ('ACCOUNT_CREATE', 'ACCOUNT_RENAME', 'ACCOUNT_LOCK', 'GRANT_CREATE', 'GRANT_REVOKE')),
    occurred_ms bigint NOT NULL,
    FOREIGN KEY (site, actor) REFERENCES member(site, id)
);

COMMIT;
