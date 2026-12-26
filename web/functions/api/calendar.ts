// The user's calendar subscriptions, one for tests and one for lessons: each a secret address that Google Calendar, Outlook or Apple Calendar reads by itself.
// E-klase can't be asked without the user's session, which is not kept here, so the app sends the events whenever it is open.
//   GET    /api/calendar?child=   -> { tests: token | null, lessons: token | null }
//   PUT    /api/calendar          <- { account, child, kind, from, events, create? }  -> { token | null }   (null: syncing is off)
//   DELETE /api/calendar          <- { account, child, kind } | { account, all: true }                      (the address stops working)
// `child` is "" for a student. In the table's `scope` lessons are "lessons_<child>", tests just the child.
// The feed itself is calendar/[file].ts.
import type { CalEvent } from "../../src/lib/ics";
import { getCookie, sameOrigin } from "../_eklase";
import { accountId, type PrefsEnv, UID_COOKIE, userId } from "../_prefs";

const MAX_BODY = 256 * 1024;
const MAX_EVENTS = 200;
/** What is over stays in the calendar, this many. */
const KEEP_PAST = 200;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isDate = (v: unknown): v is string => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(v));
const isChild = (v: unknown): v is string => typeof v === "string" && /^[\w-]{0,64}$/.test(v);
const scopeOf = (child: string, kind: unknown) => (kind === "lessons" ? `lessons_${child}` : child);

/** Only the known fields, in the known shapes. */
function clean(x: unknown): CalEvent | null {
  const e = x as Partial<Record<keyof CalEvent, unknown>> | null;
  if (!e || typeof e.key !== "string" || !e.key || typeof e.title !== "string" || !isDate(e.date)) return null;
  const t = e.times;
  const times: [string, string] | null = Array.isArray(t) && t.length === 2 && t.every((v) => typeof v === "string" && TIME.test(v)) && t[0] < t[1] ? [t[0], t[1]] : null;
  return {
    key: e.key.slice(0, 200),
    title: e.title.slice(0, 200),
    date: e.date,
    times,
    ...(typeof e.location === "string" && e.location && { location: e.location.slice(0, 200) }),
    ...(typeof e.notes === "string" && e.notes && { notes: e.notes.slice(0, 2000) }),
    ...(typeof e.remind === "number" && e.remind > 0 && e.remind <= 336 && { remind: Math.round(e.remind) }),
  };
}

export const onRequest: PagesFunction<PrefsEnv> = async ({ request, env }) => {
  if (!env.DB || !env.PREFS_SECRET) return json({ error: "Not configured" }, 501);
  const uid = await userId(env, getCookie(request, UID_COOKIE));
  if (!uid) return json({ error: "Not logged in" }, 401);

  if (request.method === "GET") {
    const child = new URL(request.url).searchParams.get("child") ?? "";
    const { results } = await env.DB.prepare("SELECT scope, token FROM calendars WHERE user_id = ?1 AND scope IN (?2, ?3)").bind(uid, child, scopeOf(child, "lessons")).all<{ scope: string; token: string }>();
    const token = (kind: string) => results.find((r) => r.scope === scopeOf(child, kind))?.token ?? null;
    return json({ tests: token("tests"), lessons: token("lessons") });
  }

  if (request.method !== "PUT" && request.method !== "DELETE") return json({ error: "Not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "Wrong origin" }, 403);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ error: "Too large" }, 413);
  let body: { account?: unknown; child?: unknown; kind?: unknown; from?: unknown; events?: unknown; create?: unknown; all?: unknown } | null = null;
  try {
    body = JSON.parse(raw);
  } catch {
    /* refused below */
  }
  if (!body) return json({ error: "Bad request" }, 400);
  // A page still showing the account signed in before must not write into or wipe this one's calendar.
  if (body.account !== accountId(uid)) return json({ error: "Another account is signed in" }, 409);

  if (request.method === "DELETE" && body.all === true) {
    await env.DB.prepare("DELETE FROM calendars WHERE user_id = ?").bind(uid).run();
    return json({ token: null });
  }

  if (!isChild(body.child) || (body.kind !== "tests" && body.kind !== "lessons")) return json({ error: "Bad request" }, 400);
  const { from } = body;
  const scope = scopeOf(body.child, body.kind);

  if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM calendars WHERE user_id = ? AND scope = ?").bind(uid, scope).run();
    return json({ token: null });
  }

  if (!isDate(from) || !Array.isArray(body.events)) return json({ error: "Bad request" }, 400);
  const row = await env.DB.prepare("SELECT events FROM calendars WHERE user_id = ? AND scope = ?").bind(uid, scope).first<{ events: string }>();
  if (!row && body.create !== true) return json({ token: null });
  // The app sends only what is ahead: from today on the new list replaces the old, earlier events stay as they were.
  const past = row ? (JSON.parse(row.events) as CalEvent[]).filter((e) => e.date < from).slice(-KEEP_PAST) : [];
  const ahead = body.events.slice(0, MAX_EVENTS).map(clean).filter((e): e is CalEvent => !!e && e.date >= from);
  const events = JSON.stringify([...past, ...ahead.sort((a, b) => a.date.localeCompare(b.date))]);
  const saved = row
    ? // Not an upsert: turned off on another device meanwhile, it must stay off.
      await env.DB.prepare("UPDATE calendars SET events = ?3, updated_at = ?4 WHERE user_id = ?1 AND scope = ?2 RETURNING token").bind(uid, scope, events, Date.now()).first<{ token: string }>()
    : await env.DB.prepare(
        "INSERT INTO calendars (user_id, scope, events, updated_at, token) VALUES (?1, ?2, ?3, ?4, ?5) " +
          "ON CONFLICT (user_id, scope) DO UPDATE SET events = excluded.events, updated_at = excluded.updated_at RETURNING token",
      ).bind(uid, scope, events, Date.now(), newToken()).first<{ token: string }>();
  return json({ token: saved?.token ?? null });
};

const newToken = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
