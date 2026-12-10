// Short-lived download links for Telegram, which downloads files itself, without our cookies. A link is the
// upstream URL, the profile headers and the access token, encrypted and authenticated (AES-GCM) with FILE_LINK_KEY,
// so it opens exactly one file, for a few minutes, and reveals nothing. No key configured: no links.

export interface LinkEnv {
  FILE_LINK_KEY?: string;
}

export interface Link {
  url: string;
  headers: Record<string, string>;
  token: string;
  name: string;
  exp: number;
}

export const LINK_TTL = 5 * 60;

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function key(secret: string) {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function seal(secret: string, link: Link): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(link));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(secret), data));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64url(out);
}

/** The link, or null if it was tampered with, made with another key, or has expired. */
export async function open(secret: string, sealed: string): Promise<Link | null> {
  try {
    const bytes = unb64url(sealed);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, await key(secret), bytes.slice(12));
    const link = JSON.parse(new TextDecoder().decode(pt)) as Link;
    return link.exp > Date.now() / 1000 ? link : null;
  } catch {
    return null;
  }
}

/** Seconds until a JWT access token expires, or undefined if it isn't a readable JWT. */
export function tokenTtl(token: string): number | undefined {
  try {
    const part = token.split(".")[1];
    const { exp } = JSON.parse(new TextDecoder().decode(unb64url(part))) as { exp?: number };
    return typeof exp === "number" ? exp - Date.now() / 1000 : undefined;
  } catch {
    return undefined;
  }
}

/** File name from Content-Disposition. */
export function dispositionName(cd: string | null): string | undefined {
  const m = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(cd ?? "");
  if (!m) return undefined;
  try {
    return decodeURIComponent(m[1] ?? m[2]);
  } catch {
    return m[1] ?? m[2];
  }
}
