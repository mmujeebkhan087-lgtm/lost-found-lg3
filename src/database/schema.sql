CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY CHECK (length(id) = 24 AND id NOT GLOB '*[^0-9a-f]*'),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (email = lower(email)),
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'security', 'student')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY CHECK (length(id) = 24 AND id NOT GLOB '*[^0-9a-f]*'),
  name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) BETWEEN 1 AND 100)
);

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY CHECK (length(id) = 24 AND id NOT GLOB '*[^0-9a-f]*'),
  name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) BETWEEN 1 AND 100)
);

CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY CHECK (length(id) = 24 AND id NOT GLOB '*[^0-9a-f]*'),
  type TEXT NOT NULL CHECK (type IN ('lost', 'found')),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 150),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 2000),
  category_id TEXT NOT NULL REFERENCES categories(id),
  location_id TEXT NOT NULL REFERENCES locations(id),
  event_date TEXT NOT NULL CHECK (
    event_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    AND date(event_date) = event_date
  ),
  photo_path TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'claimed', 'returned', 'disposed')),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY CHECK (length(id) = 24 AND id NOT GLOB '*[^0-9a-f]*'),
  item_id TEXT NOT NULL UNIQUE REFERENCES items(id),
  reporter_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  closed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS claims (
  id TEXT PRIMARY KEY CHECK (length(id) = 24 AND id NOT GLOB '*[^0-9a-f]*'),
  item_id TEXT NOT NULL REFERENCES items(id),
  claimant_id TEXT NOT NULL REFERENCES users(id),
  lost_item_id TEXT REFERENCES items(id),
  message TEXT NOT NULL DEFAULT '' CHECK (length(message) <= 1000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decided_by TEXT REFERENCES users(id),
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS handovers (
  id TEXT PRIMARY KEY CHECK (length(id) = 24 AND id NOT GLOB '*[^0-9a-f]*'),
  claim_id TEXT NOT NULL UNIQUE REFERENCES claims(id),
  confirmed_by TEXT NOT NULL REFERENCES users(id),
  notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 1000),
  handed_over_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS items_type_status_date ON items(type, status, event_date);
CREATE INDEX IF NOT EXISTS items_category ON items(category_id);
CREATE INDEX IF NOT EXISTS items_location ON items(location_id);
CREATE INDEX IF NOT EXISTS reports_status_created ON reports(status, created_at);
CREATE INDEX IF NOT EXISTS claims_item_status ON claims(item_id, status);
CREATE INDEX IF NOT EXISTS claims_claimant ON claims(claimant_id);
