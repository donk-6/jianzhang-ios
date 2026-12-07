import * as SQLite from 'expo-sqlite';

import { DEFAULT_ACCOUNTS, EXPENSE_CATEGORIES, INCOME_CATEGORIES } from './categories';

export const DB_NAME = 'jianzhang.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

const SCHEMA = `
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'creditcard',
  color TEXT NOT NULL DEFAULT '#64748B',
  sort INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  category_id TEXT NOT NULL,
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  happened_at INTEGER NOT NULL,
  merchant TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'manual',
  source_id TEXT,
  related_id INTEGER,
  raw TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tx_source ON transactions(source, source_id) WHERE source_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tx_time ON transactions(happened_at);
CREATE INDEX IF NOT EXISTS idx_tx_account_time ON transactions(account_id, happened_at, amount);

CREATE TABLE IF NOT EXISTS budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  month TEXT NOT NULL,
  category_id TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL,
  UNIQUE(month, category_id)
);

CREATE TABLE IF NOT EXISTS imports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  file_name TEXT NOT NULL,
  range_start INTEGER,
  range_end INTEGER,
  imported INTEGER NOT NULL DEFAULT 0,
  skipped INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(SCHEMA);
  for (const [i, a] of DEFAULT_ACCOUNTS.entries()) {
    await db.runAsync(
      'INSERT OR IGNORE INTO accounts (key, name, icon, color, sort) VALUES (?, ?, ?, ?, ?)',
      a.key,
      a.name,
      a.icon,
      a.color,
      i,
    );
  }
}

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync(DB_NAME).then(async (db) => {
      await migrate(db);
      return db;
    });
    dbPromise.catch(() => {
      dbPromise = null;
    });
  }
  return dbPromise;
}

/** 重新打开数据库（恢复备份后调用）。 */
export async function resetDbConnection(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise.catch(() => null);
    dbPromise = null;
    if (db) await db.closeAsync().catch(() => undefined);
  }
}

export { EXPENSE_CATEGORIES, INCOME_CATEGORIES };
