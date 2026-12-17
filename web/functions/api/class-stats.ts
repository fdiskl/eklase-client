// GET /api/class-stats?from=YYYY-MM-DD&to=YYYY-MM-DD
//   -> { ratings: { data, updatedAt } | null, journals: { "<classId>:<disciplineId>:<groupIndex>:<joinedGroupId>": { data, updatedAt } } }
// Class statistics other accounts' answers left behind (see _classStats.ts), for the caller's own class and journals
// only: both are asked from E-klase with the caller's token (and selected profile), never taken from the request.
import { API, getCookie, TOKEN_COOKIE } from "../_eklase";
import { classOf, type StatsEnv } from "../_classStats";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

interface JournalId {
  classId: number;
  disciplineId: number;
  groupIndex: number;
  joinedGroupId: number;
}

export const onRequestGet: PagesFunction<StatsEnv> = async ({ request, env }) => {
  if (!env.DB) return json({ error: "Not configured" }, 501);
  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  if (!DATE.test(from) || !DATE.test(to)) return json({ error: "Bad request" }, 400);
  // The proxy refreshes tokens; this only reads with the current one. The app calls it after the proxy has answered.
  const token = getCookie(request, TOKEN_COOKIE);
  if (!token) return json({ error: "Not logged in" }, 401);
  const profile: Record<string, string> = {};
  for (const h of ["x-profile-id", "x-class-id"]) {
    const v = request.headers.get(h);
    if (v) profile[h] = v;
  }

  const [classId, journals] = await Promise.all([
    classOf(token, profile),
    fetch(`${API}/journals`, { headers: { ...profile, Accept: "application/json", Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? (r.json() as Promise<{ journalId?: JournalId }[] | null>) : null))
      .catch(() => null),
  ]);
  if (classId == null) return json({ error: "Not logged in" }, 401);

  const wanted = new Map<string, string>(); // "<classId>|<kind>" -> response key
  for (const j of journals ?? []) {
    const id = j.journalId;
    if (!id) continue;
    wanted.set(`${id.classId}|j:${id.disciplineId}:${id.groupIndex}:${id.joinedGroupId}`, `${id.classId}:${id.disciplineId}:${id.groupIndex}:${id.joinedGroupId}`);
  }
  const classes = [...new Set([classId, ...(journals ?? []).map((j) => j.journalId?.classId).filter((c): c is number => typeof c === "number")])];
  const { results } = await env.DB.prepare(
    `SELECT class_id, kind, data, updated_at FROM class_stats WHERE period_from = ?1 AND period_to = ?2 AND class_id IN (${classes.map((_, i) => `?${i + 3}`).join(",")})`,
  )
    .bind(from, to, ...classes)
    .all<{ class_id: number; kind: string; data: string; updated_at: number }>();

  let ratings: { data: unknown; updatedAt: number } | null = null;
  const out: Record<string, { data: unknown; updatedAt: number }> = {};
  for (const r of results) {
    if (r.kind === "ratings") {
      if (r.class_id === classId) ratings = { data: JSON.parse(r.data), updatedAt: r.updated_at };
      continue;
    }
    const key = wanted.get(`${r.class_id}|${r.kind}`);
    if (key) out[key] = { data: JSON.parse(r.data), updatedAt: r.updated_at };
  }
  return json({ ratings, journals: out });
};
