BEGIN;

LOCK TABLE b5_schema IN ACCESS SHARE MODE;
LOCK TABLE equipment IN ACCESS EXCLUSIVE MODE;

-- Match the preview's whitespace trimming and leave display text untouched.
CREATE FUNCTION catalog_equipment_code(value text) RETURNS text
    LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
    RETURN upper(btrim(value, U&'\0009\000A\000B\000C\000D\001C\001D\001E\001F\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000') COLLATE "und-x-icu");

DO $$
BEGIN
    IF EXISTS (SELECT FROM equipment WHERE catalog_equipment_code(code) = '') THEN
        RAISE EXCEPTION 'CATALOG_BLANK_CODE';
    END IF;
    IF EXISTS (
        SELECT FROM equipment GROUP BY site, catalog_equipment_code(code) HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'CATALOG_DUPLICATE_CODE';
    END IF;
END;
$$;

ALTER TABLE equipment ADD CONSTRAINT equipment_code_nonblank CHECK (catalog_equipment_code(code) <> '');
CREATE UNIQUE INDEX equipment_site_normalized_code_idx ON equipment (site, catalog_equipment_code(code));

CREATE TABLE equipment_qr (
    site text NOT NULL,
    equipment text NOT NULL,
    token text NOT NULL UNIQUE CHECK (token ~ '^[0-9a-f]{32}$'),
    PRIMARY KEY (site, equipment),
    FOREIGN KEY (site, equipment) REFERENCES equipment(site, id)
);

COMMIT;
