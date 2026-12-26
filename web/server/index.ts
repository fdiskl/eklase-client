// Standalone Node.js server for Noteklase — runs the built SPA and all `/api/*` handlers locally or on any
// server/container with zero Cloudflare Workers / Wrangler dependency.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { fileURLToPath } from "node:url";
import { openLocalDb } from "./db";
import { onRequest as onCalendar } from "../functions/api/calendar";
import { onRequest as onCalendarFile } from "../functions/api/calendar/[file]";
import { onRequestGet as onClassStats } from "../functions/api/class-stats";
import { onRequest as onEk } from "../functions/api/ek/[[path]]";
import { onRequestGet as onFile } from "../functions/api/file";
import { onRequestPost as onLogin } from "../functions/api/login";
import { onRequestPost as onLogout } from "../functions/api/logout";
import { onRequest as onPrefs } from "../functions/api/prefs";
import { onRequestPost as onTelegram } from "../functions/api/telegram";
import type { SqlDatabase } from "../functions/_types";

/** Load key=value pairs from `.env` if present (does not overwrite existing environment variables). */
function loadDotEnv(file: string) {
  if (!existsSync(file)) return;
  for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (!(key in process.env)) process.env[key] = val;
  }
}

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = resolve(HERE, "..");
loadDotEnv(join(WEB_ROOT, ".env"));
loadDotEnv(join(WEB_ROOT, ".dev.vars"));

const isTrue = (v: string | undefined) => v === "1" || v === "true";

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 3000);
const DIST_DIR = resolve(process.env.DIST_DIR || join(WEB_ROOT, "dist"));
const DATABASE_PATH = process.env.DATABASE_PATH ?? join(WEB_ROOT, "data", "noteklase.sqlite");
const TRUST_PROXY = isTrue(process.env.TRUST_PROXY);
const DISABLE_LANDING = isTrue(process.env.DISABLE_LANDING);
const TELEGRAM_BOT = (process.env.TELEGRAM_BOT ?? "").trim().replace(/^@/, "");
const CONTACT_URL = (process.env.CONTACT_URL ?? "").trim();

/** Slightly above the 31 MB upload cap enforced by `/api/ek/attachments`. */
const MAX_REQUEST_BODY = 32 * 1024 * 1024;

interface RuntimeEnv {
  DB?: SqlDatabase;
  PREFS_SECRET?: string;
  FILE_LINK_KEY?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  DEBUG_PROXY?: string;
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
  ".ics": "text/calendar; charset=utf-8",
};

function runtimeHtml(rawHtml: string): string {
  const cfg: { disableLanding?: boolean; telegramBot?: string; contactUrl?: string } = {};
  if (DISABLE_LANDING) cfg.disableLanding = true;
  if (TELEGRAM_BOT) cfg.telegramBot = TELEGRAM_BOT;
  if (CONTACT_URL) cfg.contactUrl = CONTACT_URL;
  if (!Object.keys(cfg).length) return rawHtml;
  const script = `<script>window.__EK_CONFIG__=${JSON.stringify(cfg).replace(/</g, "\\u003c")};</script>`;
  return rawHtml.replace("</head>", `${script}</head>`);
}

let cachedIndexHtml: string | null = null;
function getIndexHtml(): string | null {
  if (cachedIndexHtml !== null) return cachedIndexHtml;
  const p = join(DIST_DIR, "index.html");
  if (!existsSync(p)) return null;
  cachedIndexHtml = runtimeHtml(readFileSync(p, "utf8"));
  return cachedIndexHtml;
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolveBody, rejectBody) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_REQUEST_BODY) {
        req.destroy();
        rejectBody(Object.assign(new Error("Payload too large"), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolveBody(Buffer.concat(chunks)));
    req.on("error", rejectBody);
  });
}

function requestOrigin(req: IncomingMessage): string {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.split(",")[0]?.trim();
  const proto = TRUST_PROXY && first(req.headers["x-forwarded-proto"]) === "https" ? "https" : "http";
  const host = (TRUST_PROXY ? first(req.headers["x-forwarded-host"]) : undefined) || first(req.headers.host) || `${HOST}:${PORT}`;
  return `${proto}://${host}`;
}

async function toWebRequest(req: IncomingMessage): Promise<Request> {
  const method = (req.method ?? "GET").toUpperCase();
  const url = new URL(req.url ?? "/", requestOrigin(req));
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v === undefined) continue;
    // Never let untrusted clients spoof X-Forwarded-Proto when TRUST_PROXY is off.
    if (!TRUST_PROXY && k.toLowerCase() === "x-forwarded-proto") continue;
    if (Array.isArray(v)) for (const item of v) headers.append(k, item);
    else headers.set(k, v);
  }
  const hasBody = method !== "GET" && method !== "HEAD";
  const body = hasBody ? new Uint8Array(await readBody(req)) : undefined;
  return new Request(url.toString(), { method, headers, body });
}

async function sendWebResponse(res: ServerResponse, webRes: Response, isHead: boolean) {
  res.statusCode = webRes.status;
  const cookies = typeof webRes.headers.getSetCookie === "function" ? webRes.headers.getSetCookie() : [];
  webRes.headers.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie") return;
    res.setHeader(key, value);
  });
  if (cookies.length) res.setHeader("Set-Cookie", cookies);

  if (isHead || !webRes.body) {
    res.end();
    return;
  }
  await new Promise<void>((done, fail) => {
    const stream = Readable.fromWeb(webRes.body as unknown as WebReadableStream);
    stream.on("error", fail);
    res.on("error", fail);
    res.on("finish", done);
    stream.pipe(res);
  });
}

function methodNotAllowed(allow: string) {
  return new Response("Method Not Allowed", { status: 405, headers: { Allow: allow } });
}

const waitUntil = (p: Promise<unknown>) => {
  void p.catch((e) => console.error("[server] background task failed:", e));
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const invoke = (fn: any, request: Request, env: RuntimeEnv, params: Record<string, string | string[]> = {}): Promise<Response> =>
  fn({ request, env, params, waitUntil });

async function handleApi(request: Request, env: RuntimeEnv): Promise<Response> {
  const { pathname } = new URL(request.url);
  const method = request.method;

  if (pathname === "/api/login") return method === "POST" ? invoke(onLogin, request, env) : methodNotAllowed("POST");
  if (pathname === "/api/logout") return method === "POST" ? invoke(onLogout, request, env) : methodNotAllowed("POST");
  if (pathname === "/api/prefs") return invoke(onPrefs, request, env);
  if (pathname === "/api/class-stats") return method === "GET" ? invoke(onClassStats, request, env) : methodNotAllowed("GET");
  if (pathname === "/api/file") return method === "GET" ? invoke(onFile, request, env) : methodNotAllowed("GET");
  if (pathname === "/api/calendar") return invoke(onCalendar, request, env);
  if (pathname === "/api/telegram") return method === "POST" ? invoke(onTelegram, request, env) : methodNotAllowed("POST");

  if (pathname.startsWith("/api/calendar/")) {
    const file = decodeURIComponent(pathname.slice("/api/calendar/".length));
    if (file.includes("/")) return new Response("Not found", { status: 404 });
    return invoke(onCalendarFile, request, env, { file });
  }

  if (pathname.startsWith("/api/ek/")) {
    const rest = pathname.slice("/api/ek/".length);
    let segments: string[];
    try {
      segments = rest.split("/").map((s) => decodeURIComponent(s));
    } catch {
      return Response.json({ message: "Bad path", type: "BadRequest" }, { status: 400 });
    }
    return invoke(onEk, request, env, { path: segments });
  }

  return Response.json({ error: "Not found" }, { status: 404 });
}

function serveStatic(req: IncomingMessage, res: ServerResponse, pathname: string) {
  const method = (req.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end("Method Not Allowed");
    return;
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400).end("Bad Request");
    return;
  }

  const rel = decoded.replace(/^\/+/, "");
  const filePath = resolve(DIST_DIR, rel);
  const insideDist = filePath === DIST_DIR || filePath.startsWith(`${DIST_DIR}/`);

  if (insideDist && rel && existsSync(filePath)) {
    const st = statSync(filePath);
    if (st.isFile()) {
      const ext = extname(filePath).toLowerCase();
      const headers: Record<string, string | number> = {
        "Content-Type": MIME[ext] ?? "application/octet-stream",
        "Content-Length": st.size,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": decoded.startsWith("/assets/")
          ? "public, max-age=31536000, immutable"
          : decoded === "/sw.js" || decoded === "/index.html"
            ? "no-cache"
            : "public, max-age=3600",
      };
      res.writeHead(200, headers);
      if (method === "HEAD") res.end();
      else createReadStream(filePath).pipe(res);
      return;
    }
  }

  // Never answer missing hashed build assets with index.html (avoids poisoning the service worker cache).
  if (decoded.startsWith("/assets/") || decoded === "/sw.js") {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }).end("Not Found");
    return;
  }

  const html = getIndexHtml();
  if (!html) {
    res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" }).end("Frontend build not found in dist/. Run `npm run build` first.");
    return;
  }
  const buf = Buffer.from(html, "utf8");
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Length": buf.length,
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
  });
  if (method === "HEAD") res.end();
  else res.end(buf);
}

async function main() {
  const localDb = await openLocalDb(DATABASE_PATH);
  const env: RuntimeEnv = {
    DB: localDb?.db,
    PREFS_SECRET: process.env.PREFS_SECRET || undefined,
    FILE_LINK_KEY: process.env.FILE_LINK_KEY || undefined,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN || undefined,
    TELEGRAM_WEBHOOK_SECRET: process.env.TELEGRAM_WEBHOOK_SECRET || undefined,
    DEBUG_PROXY: process.env.DEBUG_PROXY || undefined,
  };

  const server = createServer((req, res) => {
    const rawUrl = req.url ?? "/";
    const pathname = rawUrl.split("?")[0] || "/";
    if (pathname.startsWith("/api/")) {
      void (async () => {
        try {
          const webReq = await toWebRequest(req);
          const webRes = await handleApi(webReq, env);
          await sendWebResponse(res, webRes, (req.method ?? "GET").toUpperCase() === "HEAD");
        } catch (err) {
          const status = (err as { status?: number })?.status ?? 500;
          if (!res.headersSent) {
            res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ error: status === 413 ? "Payload too large" : "Internal server error" }));
          } else {
            res.end();
          }
          if (status >= 500) console.error("[server] request error:", err);
        }
      })();
      return;
    }
    serveStatic(req, res, pathname);
  });

  server.listen(PORT, HOST, () => {
    const dbNote = localDb ? `sqlite (${DATABASE_PATH})` : "disabled";
    const prefsNote = localDb && env.PREFS_SECRET ? "on" : "off";
    console.log(`Noteklase listening on http://${HOST}:${PORT}`);
    console.log(`  static: ${DIST_DIR} | db: ${dbNote} | prefs & calendars: ${prefsNote} | landing: ${DISABLE_LANDING ? "disabled" : "enabled"}`);
  });

  const shutdown = () => {
    server.close(() => {
      localDb?.close();
      process.exit(0);
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

void main();
