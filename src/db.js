import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDb(file = ':memory:') {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS shelves (
      code        TEXT PRIMARY KEY,
      owner       TEXT NOT NULL,
      open_at     INTEGER NOT NULL,
      token_hash  TEXT NOT NULL,
      created_at  INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS books (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      shelf       TEXT NOT NULL REFERENCES shelves(code) ON DELETE CASCADE,
      name        TEXT NOT NULL,
      title       TEXT NOT NULL,
      author      TEXT NOT NULL,
      lang        TEXT NOT NULL,
      genre       TEXT NOT NULL,
      reason      TEXT NOT NULL DEFAULT '',
      gift        INTEGER NOT NULL DEFAULT 0,
      created_at  INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_books_shelf ON books(shelf, id);
    CREATE INDEX IF NOT EXISTS idx_shelves_open ON shelves(open_at);
  `);
  return db;
}

// Privacidad: la estantería se borra sola un tiempo después de abrirse (los libros se van en cascada).
export function purgeExpired(db, nowMs, retentionDays) {
  return db.prepare('DELETE FROM shelves WHERE open_at < ?').run(nowMs - retentionDays * 86_400_000).changes;
}
