// Local SQLite adapter over Node's built-in `node:sqlite` (Node >= 22.5), implementing the same
// SqlDatabase interface as Cloudflare D1 so every handler in `functions/` runs unchanged without Workers.
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { SqlDatabase, SqlStatement } from "../functions/_types";
import m0001 from "../migrations/0001_prefs.sql?raw";
import m0002 from "../migrations/0002_class_stats.sql?raw";
import m0003 from "../migrations/0003_calendars.sql?raw";

const MIGRATIONS = [m0001, m0002, m0003];

interface NodeSqliteStatement {
  all(...params: unknown[]): unknown[];
  get(...params: unknown[]): unknown;
  run(...params: unknown[]): unknown;
}

interface NodeSqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): NodeSqliteStatement;
  close(): void;
}

export interface LocalDb {
  db: SqlDatabase;
  close(): void;
}

/**
 * Opens (and migrates) a local SQLite database using Node's built-in `node:sqlite`.
 * Returns null if `dbPath` is disabled ("off"/"none"/"") or if the Node version lacks `node:sqlite`.
 */
export async function openLocalDb(dbPath: string): Promise<LocalDb | null> {
  const normalized = dbPath.trim();
  if (!normalized || /^(off|none|false|0)$/i.test(normalized)) return null;

  let DatabaseSync: new (path: string) => NodeSqliteDatabase;
  try {
    const mod = (await import("node:sqlite")) as unknown as { DatabaseSync: new (path: string) => NodeSqliteDatabase };
    DatabaseSync = mod.DatabaseSync;
  } catch {
    console.warn("[server] node:sqlite is unavailable (requires Node 22.5+). Running without a database: prefs sync, calendar feeds and shared class stats are disabled.");
    return null;
  }

  if (normalized !== ":memory:") mkdirSync(dirname(normalized), { recursive: true });
  const raw = new DatabaseSync(normalized);
  raw.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  for (const sql of MIGRATIONS) raw.exec(sql);

  const wrap = (query: string, params: unknown[]): SqlStatement => ({
    bind: (...values: unknown[]) => wrap(query, values),
    async all<T>() {
      return { results: raw.prepare(query).all(...params) as T[] };
    },
    async first<T>() {
      const row = raw.prepare(query).get(...params);
      return (row === undefined ? null : row) as T | null;
    },
    async run() {
      return raw.prepare(query).run(...params);
    },
  });

  return {
    db: { prepare: (query: string) => wrap(query, []) },
    close: () => raw.close(),
  };
}
