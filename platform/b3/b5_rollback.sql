BEGIN;

-- Refuse incompatible identities and any B5 history that B3 cannot retain.
LOCK TABLE b5_schema, employee, member, account, identity_session, equipment_grant, identity_event
    IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT FROM employee WHERE role = 'ACCOUNT_ADMIN')
        OR EXISTS (SELECT FROM member WHERE role = 'ACCOUNT_ADMIN')
        OR EXISTS (SELECT FROM account)
        OR EXISTS (SELECT FROM identity_session)
        OR EXISTS (SELECT FROM equipment_grant)
        OR EXISTS (SELECT FROM identity_event)
        OR EXISTS (SELECT FROM employee WHERE NOT active OR auth_version <> 0) THEN
        RAISE EXCEPTION 'B5_DOWNGRADE_INCOMPATIBLE';
    END IF;
END
$$;

DROP TABLE identity_event, equipment_grant, identity_session, account;
ALTER TABLE member DROP COLUMN employee;
ALTER TABLE member DROP CONSTRAINT member_role_check;
ALTER TABLE member ADD CONSTRAINT member_role_check CHECK (role IN ('OPERATOR', 'MANAGER', 'TECH'));
DROP TABLE employee, b5_schema;
DROP FUNCTION b5_employee_deactivation();

COMMIT;
