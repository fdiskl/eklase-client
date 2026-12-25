// The non-/api/ek endpoints the app talks to: /api/login, /api/logout, /api/prefs, /api/calendar, /api/file, /api/telegram
import { login, logout, role } from "../role";
import { ErrRes, type Route } from "../router";

/** Per account, kept over reloads like the real ones. */
const prefsKey = () => `ek.mock.prefs.${role()}`;
const prefs = (): Record<string, { v: string; t: number }> => JSON.parse(localStorage.getItem(prefsKey()) ?? "{}");

/** Calendar subscriptions: only whether they are on; the demo has no server to answer the address. */
const feedKey = (kind: string, child: unknown) => `ek.mock.feed.${kind}.${role()}.${child ?? ""}`;
const feed = (kind: string, child: unknown) => localStorage.getItem(feedKey(kind, child));

export const routes: Route[] = [
  ["POST", /^\/api\/login$/, ({ body }) => {
    login(String(body?.username ?? ""));
    return { ok: true, account: role() };
  }],
  ["POST", /^\/api\/logout$/, () => {
    logout();
    return { ok: true };
  }],
  ["GET", /^\/api\/prefs$/, () => ({ account: role(), prefs: prefs() })],
  ["PUT", /^\/api\/prefs$/, ({ body }) => {
    if (body?.account !== role()) return new ErrRes(409, "Another account is signed in", "OtherAccount");
    localStorage.setItem(prefsKey(), JSON.stringify({ ...prefs(), [body.key]: { v: body.v, t: body.t } }));
    return { ok: true };
  }],
  ["DELETE", /^\/api\/prefs$/, ({ body }) => {
    if (body?.account !== role()) return new ErrRes(409, "Another account is signed in", "OtherAccount");
    localStorage.removeItem(prefsKey());
    return { ok: true };
  }],
  ["GET", /^\/api\/calendar$/, ({ q }) => ({ tests: feed("tests", q.get("child")), lessons: feed("lessons", q.get("child")) })],
  ["PUT", /^\/api\/calendar$/, ({ body }) => {
    if (body?.create && !feed(body.kind, body.child)) localStorage.setItem(feedKey(body.kind, body.child), (body.kind === "tests" ? "0123456789abcdef" : "fedcba9876543210").repeat(3));
    return { token: feed(body?.kind, body?.child) };
  }],
  ["DELETE", /^\/api\/calendar$/, ({ body }) => {
    if (body?.all === true) {
      const suffix = `.${role()}.`;
      for (const k of Object.keys(localStorage)) if (k.startsWith("ek.mock.feed.") && k.includes(suffix)) localStorage.removeItem(k);
    } else {
      localStorage.removeItem(feedKey(body?.kind, body?.child));
    }
    return { token: null };
  }],
  // Telegram-only helpers: the demo is never opened inside Telegram, but answer politely if asked.
  ["GET", /^\/api\/file$/, () => new ErrRes(404, "No such link", "LinksDisabled")],
  ["POST", /^\/api\/telegram$/, () => ({ ok: true })],
];
