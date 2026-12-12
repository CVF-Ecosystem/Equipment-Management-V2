-- Executable logical model v1 for SQLite. Synthetic fixtures only.
PRAGMA foreign_keys=ON;
BEGIN;
CREATE TABLE site (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL) STRICT;
CREATE TABLE member (
 site TEXT NOT NULL REFERENCES site, id TEXT NOT NULL, employee TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('OPERATOR','MANAGER','TECH')),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 PRIMARY KEY(site,id), UNIQUE(site,employee)
) STRICT;
CREATE TABLE equipment (
 site TEXT NOT NULL REFERENCES site, id TEXT NOT NULL, code TEXT NOT NULL,
 lifecycle TEXT NOT NULL CHECK(lifecycle IN ('ACTIVE','TRANSFERRED','RETIRED')),
 PRIMARY KEY(site,id), UNIQUE(site,code)
) STRICT;
CREATE TABLE operator_equipment (
 site TEXT NOT NULL, actor TEXT NOT NULL, equipment TEXT NOT NULL,
 PRIMARY KEY(site,actor,equipment),
 FOREIGN KEY(site,actor) REFERENCES member(site,id),
 FOREIGN KEY(site,equipment) REFERENCES equipment(site,id)
) STRICT;
CREATE TABLE repair (
 site TEXT NOT NULL,id TEXT NOT NULL,equipment TEXT NOT NULL,
 reporter TEXT NOT NULL,assignee TEXT,description TEXT NOT NULL CHECK(length(trim(description)) BETWEEN 1 AND 500),
 state TEXT NOT NULL CHECK(state IN ('REPORTED','ASSIGNED','CLOSED')),
 version INTEGER NOT NULL CHECK(version>0),
 opened_ms INTEGER NOT NULL CHECK(opened_ms>=0),closed_ms INTEGER,work TEXT,
 PRIMARY KEY(site,id),
 FOREIGN KEY(site,equipment) REFERENCES equipment(site,id),
 FOREIGN KEY(site,reporter) REFERENCES member(site,id),
 FOREIGN KEY(site,assignee) REFERENCES member(site,id),
 CHECK((state='REPORTED' AND assignee IS NULL) OR (state!='REPORTED' AND assignee IS NOT NULL)),
 CHECK((state='CLOSED' AND closed_ms IS NOT NULL AND closed_ms>=opened_ms AND work IS NOT NULL AND length(trim(work)) BETWEEN 1 AND 500)
 OR (state!='CLOSED' AND closed_ms IS NULL AND work IS NULL))
) STRICT;
CREATE INDEX repair_history ON repair(site,equipment,opened_ms DESC,id);
CREATE TABLE photo (
 site TEXT NOT NULL,id TEXT NOT NULL,owner TEXT NOT NULL,repair_id TEXT,
 digest TEXT NOT NULL CHECK(length(digest)=64 AND digest NOT GLOB '*[^0-9a-f]*'),
 retry_until_ms INTEGER CHECK(retry_until_ms>=0),
 PRIMARY KEY(site,id),FOREIGN KEY(site,owner) REFERENCES member(site,id),
 FOREIGN KEY(site,repair_id) REFERENCES repair(site,id)
) STRICT;
CREATE TABLE photo_blob (
 site TEXT NOT NULL,photo_id TEXT NOT NULL,content BLOB NOT NULL CHECK(length(content) BETWEEN 1 AND 65536),
 PRIMARY KEY(site,photo_id),FOREIGN KEY(site,photo_id) REFERENCES photo(site,id)
) STRICT;
CREATE TABLE event (
 site TEXT NOT NULL,repair_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>0),
 actor TEXT NOT NULL,action TEXT NOT NULL CHECK(action IN ('REPORT','ASSIGN','CLOSE','CONVERT')),
 occurred_ms INTEGER NOT NULL CHECK(occurred_ms>=0),
 PRIMARY KEY(site,repair_id,version),
 FOREIGN KEY(site,repair_id) REFERENCES repair(site,id),
 FOREIGN KEY(site,actor) REFERENCES member(site,id)
) STRICT;
CREATE TABLE request_result (
 site TEXT NOT NULL,actor TEXT NOT NULL,operation TEXT NOT NULL,request_key TEXT NOT NULL,
 fingerprint TEXT NOT NULL,repair_id TEXT NOT NULL,version INTEGER NOT NULL,
 response TEXT NOT NULL CHECK(json_valid(response)),
 retry_until_ms INTEGER CHECK(retry_until_ms>=0),
 PRIMARY KEY(site,actor,operation,request_key),
 FOREIGN KEY(site,actor) REFERENCES member(site,id),
 FOREIGN KEY(site,repair_id,version) REFERENCES event(site,repair_id,version)
) STRICT;
CREATE TABLE photo_retry (
 site TEXT NOT NULL, actor TEXT NOT NULL, request_key TEXT NOT NULL, photo_id TEXT NOT NULL,
 PRIMARY KEY(site,actor,request_key),
 FOREIGN KEY(site,actor) REFERENCES member(site,id),
 FOREIGN KEY(site,photo_id) REFERENCES photo(site,id)
) STRICT;
CREATE TRIGGER repair_new BEFORE INSERT ON repair
WHEN NEW.state!='REPORTED' OR NEW.version!=1 OR NOT EXISTS (
 SELECT 1 FROM member WHERE site=NEW.site AND id=NEW.reporter AND active=1 AND role='OPERATOR'
) OR NOT EXISTS (
 SELECT 1 FROM equipment WHERE site=NEW.site AND id=NEW.equipment AND lifecycle='ACTIVE'
)
BEGIN SELECT RAISE(ABORT,'invalid report'); END;
CREATE TRIGGER repair_assignee BEFORE UPDATE ON repair
WHEN NOT EXISTS (SELECT 1 FROM member WHERE site=NEW.site AND id=NEW.assignee AND active=1 AND role='TECH')
BEGIN SELECT RAISE(ABORT,'invalid technician'); END;
CREATE TRIGGER immutable_event_update BEFORE UPDATE ON event BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER immutable_event_delete BEFORE DELETE ON event BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER repair_transition BEFORE UPDATE ON repair
WHEN NEW.site<>OLD.site OR NEW.id<>OLD.id OR NEW.equipment<>OLD.equipment
 OR NEW.reporter<>OLD.reporter OR NEW.opened_ms<>OLD.opened_ms OR NEW.version<>OLD.version+1
 OR NOT ((OLD.state='REPORTED' AND NEW.state='ASSIGNED')
 OR (OLD.state='ASSIGNED' AND NEW.state='CLOSED' AND NEW.assignee=OLD.assignee))
BEGIN SELECT RAISE(ABORT,'invalid transition'); END;
COMMIT;
