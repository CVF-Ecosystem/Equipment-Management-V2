-- B2-C1 executable specification. Apply only after B2_SCHEMA.sql in an empty
-- synthetic database. One independent customer/source snapshot per database.
PRAGMA foreign_keys=ON;
PRAGMA recursive_triggers=ON;
BEGIN;
CREATE TABLE h2_site (
 source_site TEXT PRIMARY KEY NOT NULL CHECK(length(source_site)>0),
 site TEXT NOT NULL UNIQUE REFERENCES site(id),
 UNIQUE(source_site,site)
) STRICT;
CREATE TABLE h2_asset (
 asset_id TEXT NOT NULL CHECK(length(asset_id)>0),
 site TEXT NOT NULL,
 equipment TEXT NOT NULL,
 PRIMARY KEY(asset_id,site),
 UNIQUE(site,equipment),
 FOREIGN KEY(site,equipment) REFERENCES equipment(site,id)
) STRICT;
CREATE TABLE h2_assignment (
 asset_id TEXT NOT NULL,
 source_site TEXT NOT NULL,
 site TEXT NOT NULL,
 valid_from_ms INTEGER NOT NULL,
 valid_to_ms INTEGER CHECK(valid_to_ms>valid_from_ms),
 PRIMARY KEY(asset_id,valid_from_ms),
 FOREIGN KEY(source_site,site) REFERENCES h2_site(source_site,site),
 FOREIGN KEY(asset_id,site) REFERENCES h2_asset(asset_id,site)
) STRICT;
-- An open end means positive infinity. Adjacent windows are allowed.
CREATE TRIGGER h2_no_overlap BEFORE INSERT ON h2_assignment
WHEN EXISTS (
 SELECT 1 FROM h2_assignment a WHERE a.asset_id=NEW.asset_id
 AND (a.valid_to_ms IS NULL OR NEW.valid_from_ms<a.valid_to_ms)
 AND (NEW.valid_to_ms IS NULL OR a.valid_from_ms<NEW.valid_to_ms)
)
BEGIN SELECT RAISE(ABORT,'OVERLAP'); END;
CREATE TABLE h2_ticket (
 source_id TEXT NOT NULL PRIMARY KEY CHECK(length(source_id)>0),
 asset_id TEXT NOT NULL,
 source_site TEXT NOT NULL,
 opened_ms INTEGER NOT NULL,
 site TEXT NOT NULL,
 ticket TEXT NOT NULL,
 UNIQUE(site,ticket),
 UNIQUE(source_id,site,ticket),
 FOREIGN KEY(site,ticket) REFERENCES repair(site,id),
 FOREIGN KEY(source_site,site) REFERENCES h2_site(source_site,site),
 FOREIGN KEY(asset_id,site) REFERENCES h2_asset(asset_id,site)
) STRICT;
CREATE TRIGGER h2_ticket_at_open BEFORE INSERT ON h2_ticket
WHEN NOT EXISTS (
 SELECT 1 FROM h2_assignment a JOIN h2_asset v
 ON a.asset_id=v.asset_id AND a.site=v.site
 JOIN repair r ON r.site=v.site AND r.equipment=v.equipment
 WHERE a.asset_id=NEW.asset_id AND a.source_site=NEW.source_site
 AND a.site=NEW.site AND r.id=NEW.ticket AND r.opened_ms=NEW.opened_ms
 AND a.valid_from_ms<=NEW.opened_ms
 AND (a.valid_to_ms IS NULL OR NEW.opened_ms<a.valid_to_ms)
)
BEGIN SELECT RAISE(ABORT,'NO_MATCH_AT_OPEN'); END;
-- Record the local event observed during comparison, not a computed offset.
CREATE TABLE h2_revision (
 source_id TEXT NOT NULL,
 source_revision INTEGER NOT NULL CHECK(source_revision>0),
 site TEXT NOT NULL,
 ticket TEXT NOT NULL,
 local_version INTEGER NOT NULL CHECK(local_version>0),
 content_sha256 TEXT NOT NULL CHECK(length(content_sha256)=64 AND content_sha256 NOT GLOB '*[^0-9a-f]*'),
 PRIMARY KEY(source_id,source_revision),
 FOREIGN KEY(source_id,site,ticket) REFERENCES h2_ticket(source_id,site,ticket),
 FOREIGN KEY(site,ticket,local_version) REFERENCES event(site,repair_id,version)
) STRICT;
CREATE TABLE h2_origin (
 store TEXT NOT NULL CHECK(store IN ('MAIN','YEAR','DEEP')),
 source_key TEXT NOT NULL CHECK(length(source_key)>0),
 source_year INTEGER NOT NULL CHECK(source_year BETWEEN 1000 AND 9999),
 batch TEXT NOT NULL CHECK(length(batch)>0),
 source_id TEXT NOT NULL,
 source_revision INTEGER NOT NULL,
 PRIMARY KEY(store,source_key),
 FOREIGN KEY(source_id,source_revision) REFERENCES h2_revision(source_id,source_revision)
) STRICT;
CREATE TRIGGER h2_origin_year BEFORE INSERT ON h2_origin
WHEN NEW.source_year IS NOT (
 SELECT CAST(strftime('%Y',opened_ms/1000.0,'unixepoch','+7 hours') AS INTEGER)
 FROM h2_ticket WHERE source_id=NEW.source_id
)
BEGIN SELECT RAISE(ABORT,'BAD_SOURCE_YEAR'); END;
-- The comparison is append-only. Rebuild a separate snapshot for corrections.
CREATE TRIGGER h2_assignment_fixed BEFORE UPDATE ON h2_assignment BEGIN SELECT RAISE(ABORT,'FIXED'); END;
CREATE TRIGGER h2_assignment_keep BEFORE DELETE ON h2_assignment BEGIN SELECT RAISE(ABORT,'FIXED'); END;
CREATE TRIGGER h2_ticket_fixed BEFORE UPDATE ON h2_ticket BEGIN SELECT RAISE(ABORT,'FIXED'); END;
CREATE TRIGGER h2_ticket_keep BEFORE DELETE ON h2_ticket BEGIN SELECT RAISE(ABORT,'FIXED'); END;
CREATE TRIGGER h2_revision_fixed BEFORE UPDATE ON h2_revision BEGIN SELECT RAISE(ABORT,'FIXED'); END;
CREATE TRIGGER h2_revision_keep BEFORE DELETE ON h2_revision BEGIN SELECT RAISE(ABORT,'FIXED'); END;
CREATE TRIGGER h2_origin_fixed BEFORE UPDATE ON h2_origin BEGIN SELECT RAISE(ABORT,'FIXED'); END;
CREATE TRIGGER h2_origin_keep BEFORE DELETE ON h2_origin BEGIN SELECT RAISE(ABORT,'FIXED'); END;
CREATE TRIGGER h2_asset_fixed BEFORE UPDATE ON h2_asset BEGIN SELECT RAISE(ABORT,'FIXED'); END;
CREATE TRIGGER h2_asset_keep BEFORE DELETE ON h2_asset BEGIN SELECT RAISE(ABORT,'FIXED'); END;
CREATE TRIGGER h2_site_fixed BEFORE UPDATE ON h2_site BEGIN SELECT RAISE(ABORT,'FIXED'); END;
CREATE TRIGGER h2_site_keep BEFORE DELETE ON h2_site BEGIN SELECT RAISE(ABORT,'FIXED'); END;
COMMIT;
