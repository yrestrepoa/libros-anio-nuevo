import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDb(file = ':memory:') {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS capsules (
      code        TEXT PRIMARY KEY,
      owner       TEXT NOT NULL,
      open_at     INTEGER NOT NULL,
      token_hash  TEXT NOT NULL,
      created_at  INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS messages (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      code        TEXT NOT NULL REFERENCES capsules(code) ON DELETE CASCADE,
      name        TEXT NOT NULL,
      text        TEXT NOT NULL,
      question    TEXT NOT NULL DEFAULT '',
      color       TEXT NOT NULL,
      created_at  INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_messages_code ON messages(code, id);
  `);
  return db;
}
