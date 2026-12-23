BEGIN;

-- S05 and S06. Install after b5.sql. Adds to the existing data, removes none.
LOCK TABLE b5_schema IN ACCESS SHARE MODE;
LOCK TABLE repair, event, request_result, account, identity_event IN ACCESS EXCLUSIVE MODE;

-- The unnamed checks being widened are found by their content.
DO $$
DECLARE
    target record;
    old_constraint text;
BEGIN
    FOR target IN SELECT * FROM (VALUES
        ('repair', '%REPORTED%'),
        ('event', '%ASSIGN%'),
        ('request_result', '%photo_id%'),
        ('identity_event', '%ACCOUNT_CREATE%')
    ) AS checks(name, content) LOOP
        SELECT conname INTO STRICT old_constraint FROM pg_constraint
            WHERE conrelid = target.name::regclass AND contype = 'c'
              AND pg_get_constraintdef(oid) LIKE target.content;
        EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', target.name, old_constraint);
    END LOOP;
END $$;

-- A ticket that was never reassigned still has versions 1, 2 and 3.
ALTER TABLE repair ADD COLUMN reassignments integer NOT NULL DEFAULT 0 CHECK (reassignments >= 0);
ALTER TABLE repair ADD CONSTRAINT repair_state_check CHECK (
    (state = 'REPORTED' AND version = 1 AND reassignments = 0
        AND assignee IS NULL AND work IS NULL AND closed_ms IS NULL)
    OR (state = 'ASSIGNED' AND version = 2 + reassignments
        AND assignee IS NOT NULL AND work IS NULL AND closed_ms IS NULL)
    OR (state = 'CLOSED' AND version = 3 + reassignments
        AND assignee IS NOT NULL AND work IS NOT NULL AND closed_ms IS NOT NULL)
);

ALTER TABLE event
    ADD COLUMN reason text,
    ADD COLUMN previous_assignee text,
    ADD COLUMN assignee text,
    ADD FOREIGN KEY (site, previous_assignee) REFERENCES member(site, id),
    ADD FOREIGN KEY (site, assignee) REFERENCES member(site, id),
    ADD CONSTRAINT event_step_check CHECK (
        (version = 1 AND action = 'REPORT') OR (version = 2 AND action = 'ASSIGN')
        OR (version >= 3 AND action IN ('REASSIGN', 'CLOSE'))
    ),
    ADD CONSTRAINT event_reassign_check CHECK (
        CASE WHEN action = 'REASSIGN' THEN
            num_nonnulls(reason, previous_assignee, assignee) = 3
            AND char_length(btrim(reason)) BETWEEN 1 AND 500 AND previous_assignee <> assignee
        ELSE num_nonnulls(reason, previous_assignee, assignee) = 0 END
    );
CREATE UNIQUE INDEX event_single_step_idx ON event(site, repair_id, action) WHERE action <> 'REASSIGN';

ALTER TABLE request_result ADD CONSTRAINT request_result_target_check CHECK (
    (operation = 'photo' AND photo_id IS NOT NULL AND repair_id IS NULL AND version IS NULL)
    OR (operation IN ('report', 'assign', 'close', 'reassign')
        AND photo_id IS NULL AND repair_id IS NOT NULL AND version IS NOT NULL)
);

ALTER TABLE account ADD COLUMN reset_ms bigint;
ALTER TABLE identity_event ADD CONSTRAINT identity_event_action_check CHECK (action IN (
    'ACCOUNT_CREATE', 'ACCOUNT_RENAME', 'ACCOUNT_LOCK', 'ACCOUNT_UNLOCK', 'ACCOUNT_PASSWORD',
    'GRANT_CREATE', 'GRANT_REVOKE'
));

COMMIT;
