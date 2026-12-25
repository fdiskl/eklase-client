// Server-side E-klase OIDC login (same flow as the official family.e-klase.lv app).
const AUTH = "https://auth.e-klase.lv";
export const API = "https://my.e-klase.lv/family/api";
const CLIENT_ID = "web";
const REDIRECT_URI = "https://family.e-klase.lv/";
const UA = "Mozilla/5.0 (X11; Linux x86_64) eklase-web";

export const TOKEN_COOKIE = "ek_at";
export const REFRESH_COOKIE = "ek_rt";
// Readable by the app (src/lib/api.ts), holds nothing: while it lasts the access token is still good, so no request will
// need a refresh and they needn't wait for one another.
export const FRESH_COOKIE = "ek_ok";
// The refresh token is an encrypted OpenIddict JWE, so its lifetime can't be read. It is rotated on
// every use and each rotation re-issues the cookie, so this is a sliding "idle" limit; an expired
// token simply fails to refresh and the user logs in again.
const REFRESH_MAX_AGE = 30 * 24 * 3600;

/** Minimal cookie jar: Workers' fetch doesn't keep cookies between requests. */
class Jar {
  private cookies = new Map<string, string>();
  store(res: Response) {
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  async fetch(url: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("User-Agent", UA);
    const cookie = this.header();
    if (cookie) headers.set("Cookie", cookie);
    const res = await fetch(url, { ...init, headers, redirect: "manual" });
    this.store(res);
    return res;
  }
}

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export class LoginError extends Error {}

export interface Tokens {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  expires_in: number;
}

export async function login(username: string, password: string): Promise<Tokens> {
  const jar = new Jar();
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const authorizeUrl =
    `${AUTH}/connect/authorize?` +
    new URLSearchParams({
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: "code",
      scope: "openid offline_access",
      state: b64url(crypto.getRandomValues(new Uint8Array(16))),
      code_challenge: challenge,
      code_challenge_method: "S256",
      ui_locales: "lv",
    });

  await jar.fetch(authorizeUrl); // sets auth session cookies

  const csrfRes = await jar.fetch(`${AUTH}/connect/login/token`);
  const { token: csrf } = (await csrfRes.json()) as { token: string };

  const loginRes = await jar.fetch(`${AUTH}/connect/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-TOKEN": csrf },
    body: JSON.stringify({ username, password }),
  });
  if (loginRes.status !== 200) throw new LoginError("Nepareizs lietotājvārds vai parole");

  // Follow redirects until we hit redirect_uri?code=...
  let url = authorizeUrl;
  let code: string | null = null;
  for (let i = 0; i < 10 && !code; i++) {
    const res = await jar.fetch(url);
    const loc = res.headers.get("Location");
    if (!loc) throw new LoginError(`Authorize did not redirect (${res.status})`);
    if (loc.startsWith(REDIRECT_URI)) code = new URL(loc).searchParams.get("code");
    else {
      const next = new URL(loc, url);
      if (next.origin !== AUTH) throw new LoginError("Unexpected auth redirect");
      url = next.toString();
    }
  }
  if (!code) throw new LoginError("No authorization code received");

  const tokRes = await jar.fetch(`${AUTH}/connect/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: CLIENT_ID,
      code,
      redirect_uri: REDIRECT_URI,
      code_verifier: verifier,
    }),
  });
  if (!tokRes.ok) throw new LoginError(`Token exchange failed (${tokRes.status})`);
  return (await tokRes.json()) as Tokens;
}

/**
 * Exchanges a refresh token for new tokens. The server rotates refresh tokens: the old one stays
 * valid for ~30 s, after which replaying it revokes the whole token chain, so always store the new one.
 * Returns null if the token was rejected (expired/revoked); throws on other failures.
 */
export async function refresh(refreshToken: string): Promise<Tokens | null> {
  const res = await fetch(`${AUTH}/connect/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA },
    body: new URLSearchParams({ grant_type: "refresh_token", client_id: CLIENT_ID, refresh_token: refreshToken }),
  });
  if (res.status === 400) return null;
  if (!res.ok) throw new Error(`Token refresh failed (${res.status})`);
  return (await res.json()) as Tokens;
}

/**
 * Best-effort server-side logout. Client "web" may not use the revocation endpoint, but the
 * end-session endpoint with an id_token_hint invalidates the refresh token. id_tokens live only
 * 5 minutes, so get a fresh one first.
 */
export async function revoke(refreshToken: string): Promise<void> {
  const tokens = await refresh(refreshToken).catch(() => null);
  if (!tokens?.id_token) return;
  const params = new URLSearchParams({ id_token_hint: tokens.id_token, post_logout_redirect_uri: REDIRECT_URI });
  await fetch(`${AUTH}/connect/logout?${params}`, { headers: { "User-Agent": UA }, redirect: "manual" }).catch(() => {});
}

export function getCookie(req: Request, name: string): string | undefined {
  const raw = req.headers.get("Cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
}

export function timingEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** True when the request's Origin header matches its own origin (guards state-changing calls against CSRF). */
export const sameOrigin = (req: Request): boolean => req.headers.get("Origin") === new URL(req.url).origin;

/**
 * Inside Telegram the app sends `x-embed: 1`. Telegram Web shows Mini Apps in an iframe, where SameSite=Strict cookies
 * are never sent, so there the session lives in a partitioned cookie (CHIPS): stored for "this app inside
 * web.telegram.org" only, so other sites still can't send it. In Telegram's own apps the page is top level and the
 * partition is simply our own site. Writes keep their Origin check either way.
 */
export const isEmbedded = (req: Request) => req.headers.get("x-embed") === "1";

/**
 * True when cookies should carry the `Secure` attribute. Always true on HTTPS, Cloudflare Workers in production, and
 * embedded Telegram sessions (SameSite=None requires Secure); false only for plain HTTP local self-hosting.
 */
export const isSecureRequest = (req: Request): boolean =>
  isEmbedded(req) || req.url.startsWith("https://") || req.headers.get("x-forwarded-proto") === "https";

const cookieAttrs = (maxAge: number, embedded: boolean, secure: boolean) =>
  `${secure ? "Secure; " : ""}${embedded ? "SameSite=None; Partitioned" : "SameSite=Strict"}; Max-Age=${maxAge}`;

const cookie = (name: string, value: string, maxAge: number, embedded: boolean, secure: boolean) =>
  `${name}=${value}; Path=/api; HttpOnly; ${cookieAttrs(maxAge, embedded, secure)}`;

const freshCookie = (maxAge: number, embedded: boolean, secure: boolean) =>
  `${FRESH_COOKIE}=1; Path=/; ${cookieAttrs(maxAge, embedded, secure)}`;

export const uidCookie = (name: string, value: string, maxAge: number, embedded: boolean, secure = true) =>
  cookie(name, value, maxAge, embedded, secure);

/** Set-Cookie values for a token response. The access cookie expires a minute early to force a timely refresh. */
export function sessionCookies(t: Tokens, embedded: boolean, secure = true): string[] {
  const maxAge = Math.max(t.expires_in - 60, 0);
  const c = [cookie(TOKEN_COOKIE, t.access_token, maxAge, embedded, secure), freshCookie(maxAge, embedded, secure)];
  if (t.refresh_token) c.push(cookie(REFRESH_COOKIE, t.refresh_token, REFRESH_MAX_AGE, embedded, secure));
  return c;
}

export const clearCookies = (embedded: boolean, secure = true) => [
  cookie(TOKEN_COOKIE, "", 0, embedded, secure),
  cookie(REFRESH_COOKIE, "", 0, embedded, secure),
  freshCookie(0, embedded, secure),
];

export function withCookies(res: Response, cookies: string[]): Response {
  for (const c of cookies) res.headers.append("Set-Cookie", c);
  return res;
}
