import { isEmbedded, login, LoginError, sessionCookies, withCookies } from "../_eklase";
import { accountId, type PrefsEnv, UID_COOKIE, UID_MAX_AGE, uidCookieValue } from "../_prefs";

export const onRequestPost: PagesFunction<PrefsEnv> = async ({ request, env }) => {
  const { username, password } = (await request.json()) as { username?: string; password?: string };
  if (!username || !password) return Response.json({ error: "Missing username or password" }, { status: 400 });
  try {
    const tokens = await login(username, password);
    const embedded = isEmbedded(request);
    const cookies = sessionCookies(tokens, embedded);
    // Settings identity: derived from the account, never the password (see _prefs.ts).
    const uid = await uidCookieValue(env, tokens, username).catch(() => null);
    if (uid) cookies.push(`${UID_COOKIE}=${uid}; Path=/api; HttpOnly; Secure; ${embedded ? "SameSite=None; Partitioned" : "SameSite=Strict"}; Max-Age=${UID_MAX_AGE}`);
    return withCookies(Response.json({ ok: true, account: uid ? accountId(uid) : null }), cookies);
  } catch (e) {
    const status = e instanceof LoginError ? 401 : 502;
    return Response.json({ error: (e as Error).message }, { status });
  }
};
