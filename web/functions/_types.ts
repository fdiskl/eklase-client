// Minimal database and handler interfaces shared between Cloudflare Pages Functions (D1)
// and the standalone Node.js server (node:sqlite). Structurally compatible with D1Database.

export interface SqlStatement {
  bind(...values: unknown[]): SqlStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
}

export interface SqlDatabase {
  prepare(query: string): SqlStatement;
}

export interface FunctionContext<Env = Record<string, unknown>, Params extends Record<string, string | string[]> = Record<string, string | string[]>> {
  request: Request;
  env: Env;
  params: Params;
  waitUntil(promise: Promise<unknown>): void;
}
