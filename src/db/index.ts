import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

let cachedDb: ReturnType<typeof drizzle<typeof schema>> | null = null;
let cachedSqlite: Database.Database | null = null;
let cachedPath: string | null = null;

function resolveDbPath(): string {
  if (process.env.IELTS_DB_PATH) {
    return path.resolve(process.env.IELTS_DB_PATH);
  }
  return path.resolve(process.cwd(), "data", "ielts.db");
}

function initSchema(sqlite: Database.Database): void {
  sqlite.pragma("journal_mode = WAL");
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id TEXT NOT NULL,
      item_slug TEXT NOT NULL,
      item_type TEXT NOT NULL,
      item_title TEXT NOT NULL,
      part TEXT NOT NULL,
      score INTEGER NOT NULL,
      total INTEGER NOT NULL,
      accuracy REAL NOT NULL,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      answers_json TEXT NOT NULL,
      grading_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_attempts_item ON attempts(item_type, item_slug, created_at DESC);

    CREATE TABLE IF NOT EXISTS mistakes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id TEXT NOT NULL,
      item_slug TEXT NOT NULL,
      item_type TEXT NOT NULL,
      item_title TEXT NOT NULL,
      part TEXT NOT NULL,
      question_id TEXT NOT NULL,
      question_number INTEGER NOT NULL,
      question_type TEXT NOT NULL,
      user_answer TEXT NOT NULL,
      correct_answer TEXT NOT NULL,
      evidence TEXT,
      explanation TEXT,
      wrong_count INTEGER NOT NULL DEFAULT 1,
      mastered INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(item_id, question_id)
    );

    CREATE INDEX IF NOT EXISTS idx_mistakes_mastered ON mistakes(mastered, updated_at DESC);

    CREATE TABLE IF NOT EXISTS highlights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id TEXT NOT NULL,
      item_type TEXT NOT NULL,
      quote TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT 'yellow',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_highlights_item ON highlights(item_id, created_at DESC);
  `);
}

export function getDb() {
  const dbPath = resolveDbPath();
  if (cachedDb && cachedPath === dbPath) {
    return cachedDb;
  }

  if (cachedSqlite) {
    cachedSqlite.close();
    cachedSqlite = null;
    cachedDb = null;
  }

  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });

  const sqlite = new Database(dbPath);
  initSchema(sqlite);

  cachedSqlite = sqlite;
  cachedPath = dbPath;
  cachedDb = drizzle(sqlite, { schema });
  return cachedDb;
}
