BEGIN;
-- A permanent identity per vehicle. An arrival at a former site reuses its local key.
ALTER TABLE catalog_equipment
  ADD COLUMN asset uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  ADD UNIQUE (asset,site),
  ADD UNIQUE (asset,site,equipment);

CREATE TABLE life_period (
  asset uuid NOT NULL,
  site text NOT NULL,
  equipment text NOT NULL,
  starts_ms bigint NOT NULL,
  ends_ms bigint CHECK (ends_ms >= starts_ms),
  PRIMARY KEY (asset,starts_ms),
  FOREIGN KEY (asset,site,equipment) REFERENCES catalog_equipment(asset,site,equipment)
);
CREATE UNIQUE INDEX one_current_site ON life_period(asset) WHERE ends_ms IS NULL;
-- Original location predates the test clock. Only new assets get a baseline.
CREATE FUNCTION initial_period() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM life_period WHERE asset=NEW.asset) THEN
    INSERT INTO life_period(asset,site,equipment,starts_ms)
      VALUES (NEW.asset,NEW.site,NEW.equipment,0);
  END IF;
  RETURN NEW;
END $$;
INSERT INTO life_period(asset,site,equipment,starts_ms)
  SELECT asset,site,equipment,0 FROM catalog_equipment;
CREATE TRIGGER start_location AFTER INSERT ON catalog_equipment
  FOR EACH ROW EXECUTE FUNCTION initial_period();

CREATE TABLE life_request (
  id text PRIMARY KEY,
  asset uuid NOT NULL,
  source text NOT NULL,
  equipment text NOT NULL,
  target text REFERENCES site(id),
  kind text NOT NULL CHECK (kind IN ('TRANSFER','RETIRE')),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACCEPT','REJECT','CANCEL')),
  version integer NOT NULL,
  CHECK ((kind='RETIRE')=(target IS NULL)),
  CHECK (source<>target),
  FOREIGN KEY (asset,source,equipment) REFERENCES catalog_equipment(asset,site,equipment)
);
CREATE UNIQUE INDEX one_pending_per_vehicle ON life_request(asset) WHERE status='PENDING';
ALTER TABLE equipment_grant ADD COLUMN ended_request text REFERENCES life_request(id);
DO $$
DECLARE old_constraint text;
BEGIN
  SELECT conname INTO STRICT old_constraint FROM pg_constraint
    WHERE conrelid='equipment_grant'::regclass AND contype='c'
      AND pg_get_constraintdef(oid) LIKE '%revoked_ms%revoked_by%';
  EXECUTE format('ALTER TABLE equipment_grant DROP CONSTRAINT %I',old_constraint);
END $$;
ALTER TABLE equipment_grant ADD CHECK (
  (revoked_ms IS NULL AND revoked_by IS NULL AND ended_request IS NULL)
  OR (revoked_ms IS NOT NULL AND num_nonnulls(revoked_by,ended_request)=1)
);
CREATE TABLE life_event (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  asset uuid NOT NULL,
  site text NOT NULL,
  actor text NOT NULL,
  action text NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 500),
  occurred_ms bigint NOT NULL,
  version integer NOT NULL,
  request text REFERENCES life_request(id),
  details jsonb NOT NULL,
  FOREIGN KEY (site,actor) REFERENCES member(site,id)
);
-- Retain scheduled assignments as history, including future ones cancelled at departure.
ALTER TABLE catalog_assignment ADD COLUMN cancelled_ms bigint;
ALTER TABLE catalog_assignment DROP CONSTRAINT catalog_assignment_pkey,
  ADD COLUMN assignment_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY;
CREATE UNIQUE INDEX current_start ON catalog_assignment(site,equipment,starts_ms) WHERE cancelled_ms IS NULL;
COMMIT;
