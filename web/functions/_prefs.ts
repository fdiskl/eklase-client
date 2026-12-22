// Per-user settings in D1. Identity = an opaque id derived at login from the E-klase account id (the `sub` claim of the
// id_token, which E-klase has just verified with the password) via HMAC-SHA256 with PREFS_SECRET. Neither the password
// nor the username is stored or sent anywhere. The id travels in an HttpOnly cookie signed with the same secret, so it
// can't be forged or swapped without the secret.
import type { Tokens } from "./_eklase";

export interface PrefsEnv {
  DB?: D1Database;
  PREFS_SECRET?: string;
}

export const UID_COOKIE = "ek_uid";
export const UID_MAX_AGE = 400 * 24 * 3600;

const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}

function timingEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** `sub` of the id_token; the token came straight from E-klase's token endpoint over TLS, so it isn't re-verified. */
function subject(idToken?: string): string | null {
  try {
    const payload = idToken?.split(".")[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const sub = (JSON.parse(json) as { sub?: unknown }).sub;
    return typeof sub === "string" && sub ? sub : null;
  } catch {
    return null;
  }
}

/** Cookie value `<userId>.<signature>` for a fresh login, or null when prefs aren't configured. */
export async function uidCookieValue(env: PrefsEnv, tokens: Tokens, username: string): Promise<string | null> {
  if (!env.DB || !env.PREFS_SECRET) return null;
  const account = subject(tokens.id_token) ?? `u:${username.trim().toLowerCase()}`;
  const uid = (await hmac(env.PREFS_SECRET, `uid:${account}`)).slice(0, 32);
  return `${uid}.${(await hmac(env.PREFS_SECRET, `cookie:${uid}`)).slice(0, 32)}`;
}

/** What the browser is told: tells accounts on one device apart, useless without the signed cookie. */
export const accountId = (uid: string) => uid.slice(0, 16);

/** The user id from a request's cookie, or null if absent/forged. */
export async function userId(env: PrefsEnv, cookie: string | undefined): Promise<string | null> {
  if (!env.PREFS_SECRET || !cookie) return null;
  const [uid, sig] = cookie.split(".");
  if (!/^[0-9a-f]{32}$/.test(uid ?? "") || !sig) return null;
  return timingEqual(sig, (await hmac(env.PREFS_SECRET, `cookie:${uid}`)).slice(0, 32)) ? uid : null;
}
