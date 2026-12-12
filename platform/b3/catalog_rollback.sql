BEGIN;

-- Discard the trial QR labels while preserving equipment and its history.
LOCK TABLE equipment IN ACCESS EXCLUSIVE MODE;
DROP TABLE equipment_qr;
DROP INDEX equipment_site_normalized_code_idx;
ALTER TABLE equipment DROP CONSTRAINT equipment_code_nonblank;
DROP FUNCTION catalog_equipment_code(text);

COMMIT;
