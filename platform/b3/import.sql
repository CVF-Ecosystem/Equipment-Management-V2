BEGIN;

CREATE TABLE organization (
    id text PRIMARY KEY
);
CREATE TABLE site (
    id text PRIMARY KEY,
    organization text NOT NULL REFERENCES organization(id)
);

INSERT INTO organization(id) VALUES ('ORG-1'), ('ORG-2');
INSERT INTO site(id, organization) VALUES ('A', 'ORG-1'), ('B', 'ORG-1'), ('C', 'ORG-2');

ALTER TABLE member DROP CONSTRAINT member_site_check,
    ADD FOREIGN KEY (site) REFERENCES site(id);
ALTER TABLE employee DROP CONSTRAINT employee_site_check,
    ADD FOREIGN KEY (site) REFERENCES site(id),
    ADD COLUMN display_name text;
ALTER TABLE equipment DROP CONSTRAINT equipment_site_check,
    ADD FOREIGN KEY (site) REFERENCES site(id);

INSERT INTO employee(site, id, member_id, role, display_name)
SELECT s.id, 'E-' || s.id || '-' || seed.suffix, s.id || '-' || seed.suffix, seed.role, seed.label
FROM site s CROSS JOIN (VALUES ('M', 'MANAGER', 'Quản lý mẫu'), ('D', 'ACCOUNT_ADMIN', 'Quản trị mẫu'))
    AS seed(suffix, role, label)
ON CONFLICT DO NOTHING;

INSERT INTO member(site, id, role, employee)
SELECT site, member_id, role, id FROM employee
WHERE (role = 'MANAGER' AND member_id = site || '-M')
   OR (role = 'ACCOUNT_ADMIN' AND member_id = site || '-D')
ON CONFLICT DO NOTHING;

CREATE TABLE catalog_approved_employee (
    site text NOT NULL REFERENCES site(id),
    code text NOT NULL,
    role text NOT NULL CHECK (role IN ('OPERATOR', 'TECH')),
    PRIMARY KEY (site, code)
);
INSERT INTO catalog_approved_employee(site, code, role)
SELECT site.id, codes.code, 'OPERATOR'
FROM site CROSS JOIN (VALUES ('NV01'), ('NV02')) AS codes(code);
INSERT INTO catalog_approved_employee(site, code, role) VALUES ('A', 'NV03', 'TECH');

CREATE TABLE catalog_group (
    site text NOT NULL REFERENCES site(id),
    code text NOT NULL,
    name text NOT NULL,
    PRIMARY KEY (site, code)
);
CREATE TABLE catalog_fault_type (
    site text NOT NULL REFERENCES site(id),
    code text NOT NULL,
    name text NOT NULL,
    PRIMARY KEY (site, code)
);
CREATE TABLE catalog_equipment (
    site text NOT NULL,
    equipment text NOT NULL,
    name text NOT NULL,
    group_code text NOT NULL,
    PRIMARY KEY (site, equipment),
    FOREIGN KEY (site, equipment) REFERENCES equipment(site, id),
    FOREIGN KEY (site, group_code) REFERENCES catalog_group(site, code)
);
CREATE TABLE catalog_assignment (
    site text NOT NULL,
    equipment text NOT NULL,
    employee text NOT NULL,
    starts_ms bigint NOT NULL,
    ends_ms bigint NOT NULL CHECK (ends_ms > starts_ms),
    PRIMARY KEY (site, equipment, starts_ms),
    FOREIGN KEY (site, equipment) REFERENCES catalog_equipment(site, equipment),
    FOREIGN KEY (site, employee) REFERENCES employee(site, id)
);

CREATE TABLE catalog_import_state (
    site text PRIMARY KEY REFERENCES site(id),
    version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
    counts integer[] NOT NULL DEFAULT ARRAY[0, 0, 0, 0, 0] CHECK (cardinality(counts) = 5)
);
INSERT INTO catalog_import_state(site) SELECT id FROM site;

CREATE TABLE catalog_import_preview (
    id text PRIMARY KEY CHECK (id ~ '^[0-9a-f]{32}$'),
    site text NOT NULL REFERENCES catalog_import_state(site),
    actor text NOT NULL,
    session_hash text NOT NULL CHECK (session_hash ~ '^[0-9a-f]{64}$'),
    fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
    base_version integer NOT NULL CHECK (base_version >= 0),
    counts integer[] NOT NULL CHECK (cardinality(counts) = 5),
    confirmed_ms bigint,
    confirmed_version integer,
    FOREIGN KEY (site, actor) REFERENCES member(site, id),
    CHECK ((confirmed_ms IS NULL AND confirmed_version IS NULL)
        OR (confirmed_ms IS NOT NULL AND confirmed_version = base_version + 1 AND confirmed_version IS NOT NULL))
);

COMMIT;
