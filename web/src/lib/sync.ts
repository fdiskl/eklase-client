// Saves the synced stores (theme, Today layout, widget contents) to the account via /api/prefs and restores them on
// another device. localStorage stays the source the UI reads, so everything works offline and before the server
// answers. Per key the newest write wins, except stores with `merge` (store.ts), which combine both sides; the time of
// the last local change is kept in `ek.syncTimes`. Pulls happen at login, when the app comes back to the foreground and
// every minute while it's visible; pending uploads are flushed when it's hidden. Failures are silent: the next change,
// pull or login retries.
import { checkAccount, currentAccount, keyFor, ownKey } from "./account";
import { getDbConsent } from "./privacy";
import { adopt, mergeRemote, onLocalWrite, syncedKeys } from "./store";
import { applyAppearance } from "./theme";
import { embedHeaders } from "./telegram";

const TIMES = "ek.syncTimes";
const times = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(keyFor(TIMES)) ?? "{}");
  } catch {
    return {};
  }
};
const setTime = (key: string, t: number) => localStorage.setItem(keyFor(TIMES), JSON.stringify({ ...times(), [key]: t }));

let enabled = false; // only while logged in
/** Uploads waiting for the user to pause typing, by key. */
const pending = new Map<string, { timer: ReturnType<typeof setTimeout>; raw: string; t: number }>();

const syncAllowed = () => {
  const c = getDbConsent();
  return c.decided && c.prefs;
};

async function push(key: string, v: string, t: number, keepalive = false) {
  if (!syncAllowed()) return;
  await fetch("/api/prefs", {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...embedHeaders() },
    // The server refuses it if the cookie is another account's by now.
    body: JSON.stringify({ key, v, t, account: currentAccount() }),
    keepalive,
  }).catch(() => {});
}

onLocalWrite((key, raw) => {
  const t = Date.now();
  setTime(key, t);
  if (!enabled || !syncAllowed()) return;
  clearTimeout(pending.get(key)?.timer);
  pending.set(key, {
    raw,
    t,
    timer: setTimeout(() => {
      pending.delete(key);
      void push(key, raw, t);
    }, 800),
  });
});

/** Send what's waiting now (the page is being hidden or closed). */
function flush() {
  pending.forEach(({ timer, raw, t }, key) => {
    clearTimeout(timer);
    void push(key, raw, t, true);
  });
  pending.clear();
}

let pulling: Promise<boolean | null> | null = null;
let lastPull = 0;

async function pull(): Promise<boolean | null> {
  let remote: Record<string, { v: string; t: number }>;
  try {
    const res = await fetch("/api/prefs", { headers: embedHeaders() });
    if (!res.ok) return null; // not configured, or no account cookie yet (log in again)
    const body = (await res.json()) as { account: string; prefs: typeof remote };
    if (!enabled || checkAccount(body.account, body.prefs)) return null;
    remote = body.prefs;
  } catch {
    return null;
  }
  const local = times();
  let changed = false;
  for (const key of syncedKeys()) {
    const r = remote[key], lt = local[key] ?? 0;
    const merged = r ? mergeRemote(key, r.v) : null;
    if (merged !== null) {
      // Both sides are in the merged value: upload it if the server lacks some of it.
      if (merged !== r!.v) {
        const t = Date.now();
        setTime(key, t);
        void push(key, merged, t);
      } else setTime(key, Math.max(lt, r!.t));
    } else if (r && r.t > lt) {
      adopt(key, r.v);
      setTime(key, r.t);
      changed = true;
    } else if (lt > (r?.t ?? 0) && !pending.has(key)) {
      const raw = localStorage.getItem(keyFor(key));
      if (raw) void push(key, raw, lt);
    }
  }
  if (changed) applyAppearance();
  return Boolean(remote["ek.appearance"]);
}

/** Fetch the account's values and merge them in; concurrent calls share one request. */
function syncNow(minGap = 0) {
  if (!enabled) return Promise.resolve(null);
  if (pulling || Date.now() - lastPull < minGap) return pulling ?? Promise.resolve(null);
  lastPull = Date.now();
  pulling = pull().finally(() => (pulling = null));
  return pulling;
}

const POLL = 60_000;
let poll: ReturnType<typeof setInterval> | undefined;
const onVisibility = () => {
  if (document.visibilityState === "hidden") flush();
  else void syncNow(10_000);
};
const onOnline = () => void syncNow();
const onPageHide = () => flush();
/** Another tab changed a synced store: show its value here too (that tab uploads it). */
const onStorage = (e: StorageEvent) => {
  const key = e.key && ownKey(e.key);
  if (key && e.newValue !== null && syncedKeys().includes(key)) {
    adopt(key, e.newValue);
    if (key === "ek.appearance") applyAppearance();
  }
};

/** Call once after login: adopt newer server values, upload local ones the server lacks or has older, keep watching. */
export async function syncPrefs(): Promise<boolean | null> {
  if (!syncAllowed()) {
    stopSync();
    return null;
  }
  if (!enabled) {
    enabled = true;
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("storage", onStorage);
    poll = setInterval(() => document.visibilityState === "visible" && void syncNow(POLL / 2), POLL);
  }
  return syncNow();
}

export const stopSync = () => {
  enabled = false;
  pending.forEach(({ timer }) => clearTimeout(timer));
  pending.clear();
  clearInterval(poll);
  document.removeEventListener("visibilitychange", onVisibility);
  window.removeEventListener("online", onOnline);
  window.removeEventListener("pagehide", onPageHide);
  window.removeEventListener("storage", onStorage);
};
