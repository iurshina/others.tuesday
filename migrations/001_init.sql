CREATE TABLE submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  public_id TEXT NOT NULL UNIQUE,
  ref_hash TEXT NOT NULL UNIQUE,          -- only a hash of the private reference is stored
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','unpublished')),
  name TEXT, age INTEGER, occupation TEXT, city TEXT, country TEXT,
  tuesday TEXT NOT NULL,
  language TEXT,
  extra TEXT,
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);
CREATE INDEX submissions_status ON submissions(status, tuesday);

CREATE TABLE entries (
  submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  hour INTEGER NOT NULL CHECK (hour BETWEEN 0 AND 23),
  body TEXT NOT NULL,
  PRIMARY KEY (submission_id, hour)
);

CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  hour INTEGER CHECK (hour BETWEEN 0 AND 23),  -- NULL = general gallery
  storage_key TEXT NOT NULL,
  mime TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL
);

CREATE TABLE translations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('human','machine')),
  entries_json TEXT NOT NULL,
  extra TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE (submission_id, language, kind)
);

CREATE TABLE consents (
  submission_id INTEGER PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
  locale TEXT NOT NULL,
  statement TEXT NOT NULL,                -- the exact wording the participant agreed to
  given_at TEXT NOT NULL
);

CREATE TABLE removal_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  message TEXT,
  handled_at TEXT,
  created_at TEXT NOT NULL
);
