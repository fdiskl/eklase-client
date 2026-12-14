import { UID_COOKIE } from "../_prefs";
import { clearCookies, getCookie, isEmbedded, REFRESH_COOKIE, revoke, withCookies } from "../_eklase";

export const onRequestPost: PagesFunction = async ({ request }) => {
  // Session cookies may be SameSite=None inside Telegram, so only our own pages may log out.
  if (request.headers.get("Origin") !== new URL(request.url).origin) return Response.json({ error: "Wrong origin" }, { status: 403 });
  const rt = getCookie(request, REFRESH_COOKIE);
  if (rt) await revoke(rt);
  return withCookies(Response.json({ ok: true }), [...clearCookies(isEmbedded(request)), `${UID_COOKIE}=; Path=/api; HttpOnly; Secure; ${isEmbedded(request) ? "SameSite=None; Partitioned" : "SameSite=Strict"}; Max-Age=0`]);
};
