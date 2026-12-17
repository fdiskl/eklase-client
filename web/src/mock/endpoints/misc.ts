// The non-/api/ek endpoints the app talks to: /api/login, /api/logout, /api/prefs, /api/file, /api/telegram
import { ErrRes, type Route } from "../router";

const prefs: Record<string, { v: string; t: number }> = {};

export const routes: Route[] = [
  ["POST", /^\/api\/login$/, () => ({ ok: true })],
  ["POST", /^\/api\/logout$/, () => ({ ok: true })],
  ["GET", /^\/api\/prefs$/, () => ({ prefs })],
  ["PUT", /^\/api\/prefs$/, ({ body }) => {
    if (body?.key) prefs[body.key] = { v: body.v, t: body.t };
    return { ok: true };
  }],
  // Telegram-only helpers: the demo is never opened inside Telegram, but answer politely if asked.
  ["GET", /^\/api\/file$/, () => new ErrRes(404, "No such link", "LinksDisabled")],
  ["POST", /^\/api\/telegram$/, () => ({ ok: true })],
];
