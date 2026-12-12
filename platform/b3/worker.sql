CREATE TABLE heartbeat (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  last_seen timestamptz NOT NULL
);
CREATE TABLE jobs (
  site text NOT NULL,
  photo_id text NOT NULL,
  request_id text NOT NULL,
  lease_until timestamptz,
  attempts int NOT NULL DEFAULT 0,
  result text CHECK(result IN ('MATCH','MISMATCH')),
  PRIMARY KEY(site,photo_id),
  FOREIGN KEY(site,photo_id) REFERENCES photo(site,id)
);
