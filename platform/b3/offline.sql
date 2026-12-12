-- Disposable operator lab only. No production key provisioning.
CREATE TABLE offline_owner (
  site text NOT NULL,
  member text NOT NULL,
  owner_id text UNIQUE NOT NULL CHECK (length(owner_id)=32),
  material bytea NOT NULL CHECK (octet_length(material)=32),
  PRIMARY KEY (site, member),
  FOREIGN KEY (site, member) REFERENCES member(site, id)
);
