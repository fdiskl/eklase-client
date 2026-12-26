import { isEmbedded, isSecureRequest, login, LoginError, sameOrigin, sessionCookies, uidCookie, withCookies } from "../_eklase";
import { accountId, type PrefsEnv, UID_COOKIE, UID_MAX_AGE, uidCookieValue } from "../_prefs";

export const onRequestPost: PagesFunction<PrefsEnv> = async ({ request, env }) => {
  if (!sameOrigin(request)) return Response.json({ error: "Wrong origin" }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { username?: unknown; password?: unknown } | null;
  const username = typeof body?.username === "string" ? body.username : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!username || !password) return Response.json({ error: "Missing username or password" }, { status: 400 });
  try {
    const tokens = await login(username, password);
    const embedded = isEmbedded(request);
    const secure = isSecureRequest(request);
    const cookies = sessionCookies(tokens, embedded, secure);
    // Settings identity: derived from the account, never the password (see _prefs.ts).
    const uid = await uidCookieValue(env, tokens, username).catch(() => null);
    cookies.push(uid ? uidCookie(UID_COOKIE, uid, UID_MAX_AGE, embedded, secure) : uidCookie(UID_COOKIE, "", 0, embedded, secure));
    return withCookies(Response.json({ ok: true, account: uid ? accountId(uid) : null }), cookies);
  } catch (e) {
    const status = e instanceof LoginError ? 401 : 502;
    return Response.json({ error: (e as Error).message }, { status });
  }
};
