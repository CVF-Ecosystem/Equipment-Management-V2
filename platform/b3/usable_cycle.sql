BEGIN;

-- S07. Install after cycle.sql. Separate so the other additions do not require maintenance schedules.
LOCK TABLE maintenance_cycle, maintenance_cycle_event IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE old_constraint text;
BEGIN
    SELECT conname INTO STRICT old_constraint FROM pg_constraint
        WHERE conrelid = 'maintenance_cycle_event'::regclass AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%COMPLETE%';
    EXECUTE format('ALTER TABLE maintenance_cycle_event DROP CONSTRAINT %I', old_constraint);
END $$;
ALTER TABLE maintenance_cycle_event ADD CONSTRAINT maintenance_cycle_event_action_check
    CHECK (action IN ('CREATE', 'ADJUST', 'READ', 'CONFIRM', 'LINK', 'COMPLETE', 'TRANSFER_IN'));

-- When the schedule last arrived together with its vehicle.
ALTER TABLE maintenance_cycle ADD COLUMN arrived_ms bigint;

COMMIT;
