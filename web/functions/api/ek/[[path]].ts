// Proxy: /api/ek/<path>?<query>  ->  https://my.e-klase.lv/family/api/<path>?<query>
// GET is open; writes are limited to the few calls mail and a parent's absence applications need (WRITES). Transparently refreshes the access token
// when it is missing/expired or rejected upstream.
import { API, clearCookies, getCookie, isEmbedded, isSecureRequest, refresh, REFRESH_COOKIE, sameOrigin, sessionCookies, TOKEN_COOKIE, withCookies } from "../../_eklase";
import { capture, type StatsEnv } from "../../_classStats";
import { dispositionName, LINK_TTL, type LinkEnv, seal, tokenTtl } from "../../_links";

interface ProxyEnv extends LinkEnv, StatsEnv {
  DEBUG_PROXY?: string;
}

const API_URL = new URL(API);

/** Answers whose class part is kept for classmates without the subscription (see _classStats.ts). */
const SHARED = /^(journal-reports|evaluation-ratings)$/;

const JSON_TYPE = /^application\/json\b/i;
const FORM_TYPE = /^multipart\/form-data\b/i;

/**
 * Every write the proxy forwards: method, exact path, required content type (null: no body, and none is passed on).
 * Anything else is refused. `once`: must carry an attempt id, and each id is let through once (see firstAttempt).
 */
const WRITES: { method: string; path: RegExp; type: RegExp | null; once?: true }[] = [
  { method: "POST", path: /^mail\/messages$/, type: JSON_TYPE }, // create a draft
  { method: "PUT", path: /^mail\/messages\/\d+$/, type: JSON_TYPE }, // update a draft
  { method: "PUT", path: /^mail\/messages\/\d+\/send$/, type: JSON_TYPE, once: true }, // send a draft
  { method: "POST", path: /^attachments$/, type: FORM_TYPE }, // upload one mail attachment
  { method: "PATCH", path: /^mail\/messages\/read$/, type: JSON_TYPE }, // mark opened messages as read
  { method: "POST", path: /^non-attendance-applications$/, type: JSON_TYPE, once: true }, // a parent applies for an absence
  { method: "DELETE", path: /^non-attendance-applications\/\d+$/, type: null }, // cancel an application
  { method: "PUT", path: /^non-attendance-applications\/\d+\/catering$/, type: null }, // send a failed meal refusal again
];

/** E-klase accepts files up to 30 MB; leave room for the multipart envelope. */
const MAX_BODY = 31 * 1024 * 1024;

const FILE_PATH = /^(evaluation-reports(\/|$)|attachments\/)/;

const refuse = (status: number, message: string, type: string) => Response.json({ message, type }, { status });

const writeRule = (method: string, path: string) => WRITES.find((w) => w.method === method && w.path.test(path));
const ATTEMPT = /^[0-9a-f-]{36}$/;
const attempts = new Set<string>();

/**
 * Browsers silently repeat a request when a reused connection drops before the answer arrives, whatever the method,
 * which could send a letter twice. Every press of "Nosūtīt" (or "Pieteikt") carries its own id and each id is let
 * through once.
 * Memory covers this isolate, the cache the rest of the data centre.
 */
async function firstAttempt(origin: string, id: string): Promise<boolean> {
  if (attempts.has(id)) return false;
  if (attempts.size > 1000) attempts.clear();
  attempts.add(id);
  try {
    const key = `${origin}/api/ek/attempt/${id}`;
    const cache = (caches as unknown as { default: Cache }).default;
    if (await cache.match(key)) return false;
    await cache.put(key, new Response("1", { headers: { "Cache-Control": "max-age=600" } }));
  } catch {
    /* no cache here: memory still applies */
  }
  return true;
}

/** Null if the write may go ahead. */
function checkWrite(request: Request, path: string): Response | null {
  const rule = writeRule(request.method, path);
  if (!rule) return refuse(405, "Not allowed", "MethodNotAllowed");
  const url = new URL(request.url);
  // Cookies are SameSite=Strict already; browsers always send Origin with POST, PUT, PATCH and DELETE.
  if (!sameOrigin(request)) return refuse(403, "Wrong origin", "BadOrigin");
  if (url.search) return refuse(400, "Query not allowed", "BadRequest");
  const type = request.headers.get("Content-Type") ?? "";
  if (rule.type && !rule.type.test(type)) return refuse(415, "Wrong content type", "BadContentType");
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY) return refuse(413, "Too large", "FileIsTooLarge");
  if (rule.once && !ATTEMPT.test(request.headers.get("x-attempt-id") ?? "")) return refuse(400, "Attempt id missing", "BadRequest");
  return null;
}

export const onRequest: PagesFunction<ProxyEnv> = async ({ request, params, env, waitUntil }) => {
  const segments = ([] as string[]).concat(params.path ?? []);
  if (!segments.length || segments.some((s) => !s || s === "." || s === ".." || s.includes("/") || s.includes("\\"))) {
    return refuse(400, "Bad path", "BadRequest");
  }
  const path = segments.map(encodeURIComponent).join("/");
  const isGet = request.method === "GET";
  const refused = isGet ? null : checkWrite(request, path);
  const rule = isGet ? undefined : writeRule(request.method, path);
  if (refused) return refused;
  const embedded = isEmbedded(request);
  const secure = isSecureRequest(request);
  // `x-link: 1` (GET only): instead of the file, answer with a short-lived link to it, for Telegram to download.
  const wantsLink = isGet && request.headers.get("x-link") === "1";
  if (wantsLink && !FILE_PATH.test(path)) return refuse(403, "Download links are only allowed for files", "Forbidden");
  if (wantsLink && !env.FILE_LINK_KEY) return refuse(501, "Download links are not configured", "LinksDisabled");

  const url = `${API}/${path}${isGet ? new URL(request.url).search : ""}`;
  const target = new URL(url);
  if (target.origin !== API_URL.origin || !target.pathname.startsWith(`${API_URL.pathname}/`)) {
    return refuse(400, "Bad path", "BadRequest");
  }
  // Forward the profile/study-year selection headers used by the official app.
  // File endpoints (PDF reports, attachments) must not be asked for JSON first: E-klase then answers with an error.
  const base: Record<string, string> = { Accept: FILE_PATH.test(path) ? "*/*" : "application/json, */*" };
  for (const h of ["x-profile-id", "x-class-id", ...(rule?.type ? ["content-type"] : [])]) {
    const v = request.headers.get(h);
    if (v) base[h] = v;
  }
  // A request body can be read only once, so buffer it: it may have to be sent again after a token refresh.
  const body = !rule?.type ? undefined : await request.arrayBuffer();
  if (body && body.byteLength > MAX_BODY) return refuse(413, "Too large", "FileIsTooLarge");
  let used = "";
  const call = (token: string) => (used = token, fetch(url, { method: request.method, body, redirect: isGet ? "follow" : "manual", headers: { ...base, Authorization: `Bearer ${token}` } }));
  if (rule?.once && !(await firstAttempt(new URL(request.url).origin, request.headers.get("x-attempt-id")!)))
    return refuse(409, "Already being sent", "DuplicateAttempt");

  let token = getCookie(request, TOKEN_COOKIE);
  // A link must outlive the token inside it for a while: start from a fresh one if this one is about to expire.
  if (wantsLink && token && (tokenTtl(token) ?? Infinity) < LINK_TTL + 60) token = undefined;
  const rt = getCookie(request, REFRESH_COOKIE);
  let cookies: string[] = [];
  let upstream: Response | undefined;
  try {
    if (token) upstream = await call(token);
    // The only case where a request is repeated. A 401 is refused before E-klase acts on the request, so a write
    // can't happen twice. Network errors and 5xx are never retried: there the first attempt may have gone through.
    if ((!upstream || upstream.status === 401) && rt) {
      const tokens = await refresh(rt).catch(() => undefined); // undefined = transient error, keep cookies
      if (tokens) {
        cookies = sessionCookies(tokens, embedded, secure);
        upstream = undefined;
        upstream = await call(tokens.access_token);
      } else if (tokens === null) cookies = clearCookies(embedded, secure);
    }
  } catch {
    // Keep the rotated refresh token even when the call after it failed.
    return withCookies(refuse(502, "E-klase did not answer", "UpstreamUnreachable"), cookies);
  }
  if (!upstream) return withCookies(Response.json({ error: "Not logged in" }, { status: 401 }), cookies);

  if (wantsLink && upstream.ok) {
    void upstream.body?.cancel();
    const name = dispositionName(upstream.headers.get("Content-Disposition")) ?? "fails";
    const headers: Record<string, string> = {};
    for (const h of ["x-profile-id", "x-class-id"]) if (base[h]) headers[h] = base[h];
    const ttl = Math.min(LINK_TTL, (tokenTtl(used) ?? LINK_TTL + 60) - 60);
    const k = await seal(env.FILE_LINK_KEY!, { url, headers, token: used, name, exp: Math.floor(Date.now() / 1000 + ttl) });
    const link = Response.json({ url: `/api/file?k=${k}`, name }, { headers: { "Cache-Control": "private, no-store" } });
    return withCookies(link, cookies);
  }

  const headers = new Headers({ "Cache-Control": "private, no-store" });
  for (const h of ["Content-Type", "Content-Disposition", "Content-Length"]) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  // Optional trace (never logs tokens): enabled only when DEBUG_PROXY=1.
  if (env.DEBUG_PROXY === "1" || env.DEBUG_PROXY === "true") {
    const sent = Object.fromEntries(Object.entries(base).filter(([k]) => k !== "Authorization"));
    console.log(`[ek] ${request.method} ${url} -> ${upstream.status} ${upstream.headers.get("Content-Type") ?? ""}`, JSON.stringify(sent));
    if (!upstream.ok) console.log(`[ek] error body: ${(await upstream.clone().text().catch(() => "")).slice(0, 500)}`);
  }
  // Only share anonymous class averages when the client explicitly opted in (`x-share-stats: 1`).
  if (isGet && upstream.ok && env.DB && SHARED.test(path) && request.headers.get("x-share-stats") === "1") {
    const profile: Record<string, string> = {};
    for (const h of ["x-profile-id", "x-class-id"]) if (base[h]) profile[h] = base[h];
    const copy = upstream.clone();
    const query = new URL(request.url).searchParams;
    // After the answer has gone out; a failure here only means nothing is shared this time.
    waitUntil(copy.json().then((body) => capture(env, path, query, body, used, profile)).catch((e) => console.log(`[class-stats] ${e}`)));
  }
  const res = new Response(upstream.body, { status: upstream.status, headers });
  return withCookies(res, cookies);
};
