import { clearCookies, getCookie, REFRESH_COOKIE, revoke, withCookies } from "../_eklase";

export const onRequestPost: PagesFunction = async ({ request }) => {
  const rt = getCookie(request, REFRESH_COOKIE);
  if (rt) await revoke(rt);
  return withCookies(Response.json({ ok: true }), clearCookies());
};
