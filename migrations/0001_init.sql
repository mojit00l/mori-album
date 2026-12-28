-- Mori Album — D1 schema (0001)
-- The Worker also runs this schema automatically on the first API call (ensureSchema in src/worker.js),
-- so applying this migration by hand is optional.

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS albums (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  name_fa TEXT,
  icon TEXT NOT NULL DEFAULT '📁',
  color TEXT NOT NULL DEFAULT '#0ea5e9',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tg_file_id TEXT NOT NULL,
  tg_thumb_file_id TEXT,
  tg_message_id INTEGER,
  filename TEXT NOT NULL,
  mime_type TEXT,
  size_bytes INTEGER,
  width INTEGER,
  height INTEGER,
  album_id INTEGER,
  tags_json TEXT NOT NULL DEFAULT '[]',
  is_favorite INTEGER NOT NULL DEFAULT 0,
  caption TEXT,
  taken_date TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (album_id) REFERENCES albums(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_photos_album ON photos(album_id);
CREATE INDEX IF NOT EXISTS idx_photos_favorite ON photos(is_favorite);
CREATE INDEX IF NOT EXISTS idx_photos_created ON photos(created_at);
CREATE INDEX IF NOT EXISTS idx_photos_taken ON photos(taken_date);

-- Friendly starter albums (only inserted when the table is empty — done by the Worker seed too).
INSERT INTO albums (name, name_fa, icon, color)
SELECT 'Travel', 'سفرها', '🌄', '#0ea5e9'
WHERE NOT EXISTS (SELECT 1 FROM albums);

INSERT INTO albums (name, name_fa, icon, color)
SELECT 'Receipts & Docs', 'رسید و اسناد', '🧾', '#f59e0b'
WHERE (SELECT COUNT(*) FROM albums) = 1;

INSERT INTO albums (name, name_fa, icon, color)
SELECT 'Work', 'کار', '💼', '#0f766e'
WHERE (SELECT COUNT(*) FROM albums) = 2;

INSERT INTO albums (name, name_fa, icon, color)
SELECT 'Family', 'خانواده', '🏡', '#ec4899'
WHERE (SELECT COUNT(*) FROM albums) = 3;

INSERT INTO albums (name, name_fa, icon, color)
SELECT 'Screenshots', 'اسکرین‌شات', '🖥️', '#10b981'
WHERE (SELECT COUNT(*) FROM albums) = 4;
