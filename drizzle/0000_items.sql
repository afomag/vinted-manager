CREATE TABLE items (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  updated TEXT NOT NULL,
  data TEXT,
  PRIMARY KEY (owner, id)
);
