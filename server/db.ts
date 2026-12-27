import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export type DB = Database.Database

export function openDb(path: string): DB {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new Database(path)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS logins (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS days (
      id INTEGER PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      location TEXT,
      creator_id INTEGER NOT NULL REFERENCES users(id),
      started_at INTEGER NOT NULL,
      ended_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS members (
      day_id INTEGER NOT NULL REFERENCES days(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      track TEXT,
      last TEXT,
      runs INTEGER NOT NULL DEFAULT 0,
      distance REAL NOT NULL DEFAULT 0,
      vertical REAL NOT NULL DEFAULT 0,
      maxSpeed REAL NOT NULL DEFAULT 0,
      skiTime REAL NOT NULL DEFAULT 0,
      jumps INTEGER NOT NULL DEFAULT 0,
      bestAir REAL NOT NULL DEFAULT 0,
      altitude REAL,
      PRIMARY KEY (day_id, user_id)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS members_user ON members(user_id);
    CREATE TABLE IF NOT EXISTS runs (
      day_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      n INTEGER NOT NULL,
      data TEXT NOT NULL,
      PRIMARY KEY (day_id, user_id, n),
      FOREIGN KEY (day_id, user_id) REFERENCES members(day_id, user_id) ON DELETE CASCADE
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS positions (
      day_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      t INTEGER NOT NULL,
      lat REAL NOT NULL,
      lon REAL NOT NULL,
      alt REAL,
      speed REAL,
      PRIMARY KEY (day_id, user_id, t),
      FOREIGN KEY (day_id, user_id) REFERENCES members(day_id, user_id) ON DELETE CASCADE
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS resorts (
      key TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      fetched_at INTEGER NOT NULL
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS tiles (key TEXT PRIMARY KEY, png BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS jumps (
      day_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      t INTEGER NOT NULL,
      air REAL NOT NULL,
      PRIMARY KEY (day_id, user_id, t),
      FOREIGN KEY (day_id, user_id) REFERENCES members(day_id, user_id) ON DELETE CASCADE
    ) WITHOUT ROWID;
  `)
  return db
}
