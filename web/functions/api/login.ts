import { isEmbedded, login, LoginError, sessionCookies, withCookies } from "../_eklase";

export const onRequestPost: PagesFunction = async ({ request }) => {
  const { username, password } = (await request.json()) as { username?: string; password?: string };
  if (!username || !password) return Response.json({ error: "Missing username or password" }, { status: 400 });
  try {
    const tokens = await login(username, password);
    return withCookies(Response.json({ ok: true }), sessionCookies(tokens, isEmbedded(request)));
  } catch (e) {
    const status = e instanceof LoginError ? 401 : 502;
    return Response.json({ error: (e as Error).message }, { status });
  }
};
