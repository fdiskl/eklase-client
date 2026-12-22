// Tiny router for the mocked /api/* surface. Handlers return JSON values, or one of the response helpers below.
import { ctxFor, type Ctx } from "./model/profiles";
import { isSignedOut } from "./role";

export interface Req {
  method: string;
  /** Path below /api/ek, e.g. "/diary". For /api/login etc. it is the full path, e.g. "/api/login". */
  path: string;
  q: URLSearchParams;
  headers: Headers;
  body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  form: FormData | null;
  ctx: Ctx;
}

export class FileRes {
  constructor(public bytes: Uint8Array, public name: string, public type: string) {}
}
export class ErrRes {
  constructor(public status: number, public message: string, public type?: string, public code?: string) {}
}

export type Handler = (req: Req, m: RegExpExecArray) => unknown;
export type Route = [method: string, pattern: RegExp, handler: Handler];

export interface Out {
  status: number;
  body: BodyInit | null;
  headers: Record<string, string>;
}

export async function dispatch(routes: Route[], input: Request | { url: string; method?: string; headers?: HeadersInit; body?: BodyInit | null }): Promise<Out> {
  const url = new URL(input.url, location.origin);
  const method = (input.method ?? "GET").toUpperCase();
  const headers = new Headers(input.headers);
  const full = url.pathname;
  const path = full.startsWith("/api/ek/") ? full.slice("/api/ek".length) : full;
  let body: unknown = null;
  let form: FormData | null = null;
  const raw = (input as Request).body !== undefined ? (input as { body?: unknown }).body : null;
  if (raw instanceof FormData) form = raw;
  else if (typeof raw === "string" && raw) body = JSON.parse(raw);
  else if (input instanceof Request && method !== "GET") body = await input.json().catch(() => null);
  const ctx = ctxFor(headers);
  if (path !== full) {
    if (isSignedOut()) return out(new ErrRes(401, "An unexpected error occurred.", "SecurityError"));
    if (!ctx && !path.startsWith("/user/profiles/")) return out(new ErrRes(403, "An unexpected error occurred.", "SecurityError", "ProfileNotAvailable"));
  }
  const req: Req = { method, path, q: url.searchParams, headers, body, form, ctx: ctx! };

  for (const [m, re, h] of routes) {
    if (m !== method) continue;
    const match = re.exec(path);
    if (!match) continue;
    return out(await h(req, match));
  }
  console.warn(`[mock] no handler for ${method} ${path}${url.search}; answering with an empty list`);
  return out([]);
}

function out(v: unknown): Out {
  if (v instanceof FileRes) {
    return {
      status: 200,
      body: v.bytes as unknown as BodyInit,
      headers: { "Content-Type": v.type, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(v.name)}` },
    };
  }
  if (v instanceof ErrRes) return { status: v.status, body: JSON.stringify({ message: v.message, type: v.type, code: v.code }), headers: { "Content-Type": "application/json" } };
  if (v === null || v === undefined) return { status: 200, body: "", headers: {} };
  return { status: 200, body: JSON.stringify(v), headers: { "Content-Type": "application/json" } };
}
