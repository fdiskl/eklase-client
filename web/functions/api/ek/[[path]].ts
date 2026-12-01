// Read-only proxy: GET /api/ek/<path>?<query>  ->  GET https://my.e-klase.lv/family/api/<path>?<query>
// Transparently refreshes the access token when it is missing/expired or rejected upstream.
import { API, clearCookies, getCookie, refresh, REFRESH_COOKIE, sessionCookies, TOKEN_COOKIE, withCookies } from "../../_eklase";

export const onRequestGet: PagesFunction = async ({ request, params }) => {
  const path = ([] as string[]).concat(params.path ?? []).map(encodeURIComponent).join("/");
  const url = `${API}/${path}${new URL(request.url).search}`;
  // Forward the profile/study-year selection headers used by the official app.
  const extra: Record<string, string> = {};
  for (const h of ["x-profile-id", "x-class-id"]) {
    const v = request.headers.get(h);
    if (v) extra[h] = v;
  }
  const get = (token: string) =>
    fetch(url, { headers: { ...extra, Authorization: `Bearer ${token}`, Accept: "application/json, */*" } });

  const token = getCookie(request, TOKEN_COOKIE);
  const rt = getCookie(request, REFRESH_COOKIE);
  let upstream = token ? await get(token) : undefined;
  let cookies: string[] = [];

  if ((!upstream || upstream.status === 401) && rt) {
    const tokens = await refresh(rt).catch(() => undefined); // undefined = transient error, keep cookies
    if (tokens) {
      cookies = sessionCookies(tokens);
      upstream = await get(tokens.access_token);
    } else if (tokens === null) cookies = clearCookies();
  }
  if (!upstream) return withCookies(Response.json({ error: "Not logged in" }, { status: 401 }), cookies);

  const headers = new Headers({ "Cache-Control": "private, no-store" });
  for (const h of ["Content-Type", "Content-Disposition", "Content-Length"]) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  const res = new Response(upstream.body, { status: upstream.status, headers });
  return withCookies(res, cookies);
};
