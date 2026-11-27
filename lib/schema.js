// Creates the tables on first use, so a new Cloudflare database needs no setup by hand.
// Kept in step with schema.sql.
let ready = null;

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('photo','video','audio')), mime TEXT NOT NULL, name TEXT, taken_at TEXT NOT NULL, width INTEGER, height INTEGER, duration REAL, bytes INTEGER, has_display INTEGER NOT NULL DEFAULT 0, has_thumb INTEGER NOT NULL DEFAULT 0, ready INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))`,
  `CREATE INDEX IF NOT EXISTS media_taken ON media(taken_at)`,
  `CREATE TABLE IF NOT EXISTS moments (id TEXT PRIMARY KEY, title TEXT NOT NULL, words TEXT NOT NULL DEFAULT '', date TEXT NOT NULL, media TEXT NOT NULL DEFAULT '[]', first_name TEXT, birthday INTEGER NOT NULL DEFAULT 0, voice_id TEXT, tone INTEGER NOT NULL DEFAULT 1, hearts INTEGER NOT NULL DEFAULT 0, edited INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))`,
  `CREATE INDEX IF NOT EXISTS moments_date ON moments(date)`,
  `CREATE TABLE IF NOT EXISTS firsts (name TEXT PRIMARY KEY, sort INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS letters (id TEXT PRIMARY KEY, from_name TEXT NOT NULL, open_age INTEGER NOT NULL, body TEXT NOT NULL, approved INTEGER NOT NULL DEFAULT 0, image_id TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))`,
  `CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)`,
];
const FIRSTS = ["First smile", "First laugh", "First roll", "First food", "First time sitting", "First time at the sea", "First crawl", "First word", "First steps", "First tooth", "First wave", "First haircut", "First birthday", "First shoes", "First snow", "First drawing"];

export function ensureSchema(env) {
  if (!ready) {
    ready = (async () => {
      await env.DB.batch(STATEMENTS.map((s) => env.DB.prepare(s)));
      // Added later: a letter can be a photo (e.g. of a handwritten letter). Older databases get the column here.
      const cols = await env.DB.prepare("PRAGMA table_info(letters)").all();
      if (!cols.results.some((c) => c.name === "image_id")) {
        await env.DB.prepare("ALTER TABLE letters ADD COLUMN image_id TEXT").run().catch((e) => {
          if (!/duplicate column/i.test(String(e && e.message))) throw e;
        });
      }
      // Seed the firsts list once only, so ones Tony removes stay removed.
      const seeded = await env.DB.prepare("SELECT v FROM meta WHERE k = 'seeded'").first();
      if (!seeded) {
        await env.DB.batch([
          ...FIRSTS.map((n, i) => env.DB.prepare("INSERT OR IGNORE INTO firsts (name, sort) VALUES (?, ?)").bind(n, i + 1)),
          env.DB.prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('seeded', '1')"),
        ]);
      }
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}
