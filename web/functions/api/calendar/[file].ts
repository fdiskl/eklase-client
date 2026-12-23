// GET /api/calendar/<token>.ics -> the subscribed calendar. Read by calendar services, so no cookies: the token is the key.
import { toIcs, type CalEvent } from "../../../src/lib/ics";
import type { PrefsEnv } from "../../_prefs";

const gone = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

export const onRequest: PagesFunction<PrefsEnv, "file"> = async ({ request, env, params }) => {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Not allowed", { status: 405 });
  const token = /^([0-9a-f]{48})\.ics$/.exec(String(params.file))?.[1];
  if (!env.DB || !token) return gone();
  const row = await env.DB.prepare("SELECT scope, events, updated_at FROM calendars WHERE token = ?").bind(token).first<{ scope: string; events: string; updated_at: number }>();
  if (!row) return gone();
  const body = toIcs(JSON.parse(row.events) as CalEvent[], new Date(row.updated_at), row.scope.startsWith("lessons_") ? "Stundas" : "Pārbaudes darbi");
  return new Response(request.method === "HEAD" ? null : body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="noteklase.ics"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
};
