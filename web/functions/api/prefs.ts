// GET    /api/prefs        -> { account, prefs: { [key]: { v: <json string>, t: <ms> } } }
// PUT    /api/prefs        <- { key, v, t, account }   (last write wins by `t`; mergeable stores merge on the client first)
// DELETE /api/prefs        <- { account }              (deletes every stored preference for this account)
// Only the keys below can be stored, each capped in size.
import { getCookie, sameOrigin } from "../_eklase";
import { accountId, type PrefsEnv, UID_COOKIE, userId } from "../_prefs";

// Key -> largest value (chars). Widgets hold the user's notes and to-do lists.
const KEYS = new Map([
  ["ek.dbConsent", 2048],
  ["ek.appearance", 32 * 1024],
  ["ek.todayLayout", 32 * 1024],
  ["ek.widgets", 256 * 1024],
  ["ek.plainAvg", 16],
  ["ek.loginOnly", 16],
  ["ek.goals", 4 * 1024],
  ["ek.nav", 2 * 1024],
  ["ek.me", 1024],
  ["ek.subjectColors", 8 * 1024],
  ["ek.subjectIcons", 8 * 1024],
]);

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export const onRequest: PagesFunction<PrefsEnv> = async ({ request, env }) => {
  if (!env.DB || !env.PREFS_SECRET) return json({ error: "Prefs are not configured" }, 501);
  const uid = await userId(env, getCookie(request, UID_COOKIE));
  if (!uid) return json({ error: "Not logged in" }, 401);

  if (request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT key, value, updated_at FROM prefs WHERE user_id = ?").bind(uid).all<{ key: string; value: string; updated_at: number }>();
    return json({ account: accountId(uid), prefs: Object.fromEntries(results.map((r) => [r.key, { v: r.value, t: r.updated_at }])) });
  }

  if (request.method === "DELETE") {
    if (!sameOrigin(request)) return json({ error: "Wrong origin" }, 403);
    const body = (await request.json().catch(() => null)) as { account?: unknown } | null;
    if (!body || body.account !== accountId(uid)) return json({ error: "Another account is signed in" }, 409);
    await env.DB.prepare("DELETE FROM prefs WHERE user_id = ?").bind(uid).run();
    return json({ ok: true });
  }

  if (request.method !== "PUT") return json({ error: "Not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "Wrong origin" }, 403);
  const body = (await request.json().catch(() => null)) as { key?: unknown; v?: unknown; t?: unknown; account?: unknown } | null;
  if (!body || typeof body.key !== "string" || !KEYS.has(body.key) || typeof body.v !== "string" || body.v.length > KEYS.get(body.key)!) return json({ error: "Bad request" }, 400);
  // Written by a page still showing another account (someone else has signed in since), or by one from before accounts
  // were kept apart: it might be anyone's.
  if (body.account !== accountId(uid)) return json({ error: "Another account is signed in" }, 409);
  try {
    JSON.parse(body.v);
  } catch {
    return json({ error: "Bad request" }, 400);
  }
  // Never trust a client clock to win forever: cap at a minute ahead of the server.
  const now = Date.now();
  const t = typeof body.t === "number" && Number.isFinite(body.t) ? Math.min(Math.floor(body.t), now + 60_000) : now;
  await env.DB.prepare(
    "INSERT INTO prefs (user_id, key, value, updated_at) VALUES (?1, ?2, ?3, ?4) " +
      "ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at WHERE excluded.updated_at >= prefs.updated_at",
  ).bind(uid, body.key, body.v, t).run();
  return json({ ok: true });
};
