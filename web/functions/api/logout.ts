import { UID_COOKIE } from "../_prefs";
import { clearCookies, getCookie, isEmbedded, isSecureRequest, REFRESH_COOKIE, revoke, sameOrigin, uidCookie, withCookies } from "../_eklase";

export const onRequestPost: PagesFunction = async ({ request }) => {
  // Session cookies may be SameSite=None inside Telegram, so only our own pages may log out.
  if (!sameOrigin(request)) return Response.json({ error: "Wrong origin" }, { status: 403 });
  const rt = getCookie(request, REFRESH_COOKIE);
  if (rt) await revoke(rt);
  const embedded = isEmbedded(request);
  const secure = isSecureRequest(request);
  return withCookies(Response.json({ ok: true }), [...clearCookies(embedded, secure), uidCookie(UID_COOKIE, "", 0, embedded, secure)]);
};
