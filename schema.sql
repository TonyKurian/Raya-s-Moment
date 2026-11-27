-- Raya's Moments database (Cloudflare D1 / SQLite). Safe to run more than once.
-- You don't need to run this by hand: the app creates these tables on first use (lib/schema.js).

-- Every photo, video and voice note. Files live in R2 under media/<id>/<variant>.
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('photo','video','audio')),
  mime TEXT NOT NULL,
  name TEXT,
  taken_at TEXT NOT NULL,          -- ISO date-time the photo was taken (or the file date)
  width INTEGER, height INTEGER,
  duration REAL,                   -- seconds, for video and audio
  bytes INTEGER,
  has_display INTEGER NOT NULL DEFAULT 0,  -- a smaller fast copy exists
  has_thumb INTEGER NOT NULL DEFAULT 0,
  ready INTEGER NOT NULL DEFAULT 0,        -- original fully uploaded
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS media_taken ON media(taken_at);

-- A Moment: Tony's title and words over a few chosen photos or videos.
CREATE TABLE IF NOT EXISTS moments (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  words TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,              -- YYYY-MM-DD
  media TEXT NOT NULL DEFAULT '[]',-- JSON array of media ids, first one is the featured print
  first_name TEXT,                 -- e.g. "First steps"
  birthday INTEGER NOT NULL DEFAULT 0,
  voice_id TEXT,                   -- media id of a voice note
  tone INTEGER NOT NULL DEFAULT 1, -- blend photos into the album look (originals untouched)
  hearts INTEGER NOT NULL DEFAULT 0,
  edited INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS moments_date ON moments(date);

-- The firsts checklist. A first is ticked when a Moment is marked with its name.
CREATE TABLE IF NOT EXISTS firsts (
  name TEXT PRIMARY KEY,
  sort INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO firsts (name, sort) VALUES
 ('First smile',1),('First laugh',2),('First roll',3),('First food',4),('First time sitting',5),
 ('First time at the sea',6),('First crawl',7),('First word',8),('First steps',9),('First tooth',10),
 ('First wave',11),('First haircut',12),('First birthday',13),('First shoes',14),('First snow',15),('First drawing',16);

-- Letters to Raya. Family can send one; it shows after Tony approves it.
-- The body stays sealed (never sent to viewers) until Raya reaches open_age.
CREATE TABLE IF NOT EXISTS letters (
  id TEXT PRIMARY KEY,
  from_name TEXT NOT NULL,
  open_age INTEGER NOT NULL,       -- years old when it opens
  body TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0,
  image_id TEXT,                   -- photo letter: one media id, or a JSON array of ids for several pages; body may then be ''
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Databases made before photo letters get the column automatically (lib/schema.js). By hand it would be:
--   ALTER TABLE letters ADD COLUMN image_id TEXT;

CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
