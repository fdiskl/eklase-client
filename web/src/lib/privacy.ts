// Per-account, device-local consent for everything Noteklase can store in the server database
// (`prefs`, `class_stats`, `calendars`). Kept strictly in localStorage (never auto-synced), so choosing
// "store nothing in the DB" never writes anything to the DB.
import { currentAccount, keyFor, ownKey } from "./account";
import { store } from "./store";
import { embedHeaders } from "./telegram";

export interface DbConsent {
  /** False on first login until the user confirms their choices. Nothing is written to the DB while false. */
  decided: boolean;
  /** Sync theme, Today layout, notes, to-dos, goals, menu and subject colours across devices (`prefs`). */
  prefs: boolean;
  /** Share anonymous class averages from E-klase reports so classmates without Ģimenes komplekts can compare (`class_stats`). */
  classStats: boolean;
  /** Allow storing test/lesson feeds on the server for live calendar subscriptions (`calendars`). */
  calendars: boolean;
}

export const KEY = "ek.dbConsent";

export const DEFAULT_CONSENT: DbConsent = {
  decided: false,
  prefs: false,
  classStats: false,
  calendars: false,
};

const consentStore = store<DbConsent>(KEY, DEFAULT_CONSENT);

export const useDbConsent = consentStore.use;
export const getDbConsent = consentStore.get;

export function setDbConsent(patch: Partial<DbConsent>) {
  consentStore.set({ ...consentStore.get(), ...patch, decided: true });
}

export function saveDbConsent(choice: Omit<DbConsent, "decided">) {
  consentStore.set({ decided: true, ...choice });
}

/** Header sent to `/api/ek/*` only when the user explicitly opted in to sharing anonymous class averages. */
export function shareStatsHeaders(): Record<string, string> {
  const c = consentStore.get();
  return c.decided && c.classStats ? { "x-share-stats": "1" } : {};
}

// Keep multiple tabs for the same account in step immediately when privacy toggles change.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (!e.key || ownKey(e.key) !== KEY || !e.newValue) return;
    try {
      const next = JSON.parse(e.newValue) as Partial<DbConsent>;
      consentStore.set({ ...DEFAULT_CONSENT, ...next });
    } catch {
      /* ignore malformed value */
    }
  });
}

/** Delete all synced preferences for the current account from the server DB. Returns false on network/server error. */
export async function deleteRemotePrefs(): Promise<boolean> {
  try {
    const res = await fetch("/api/prefs", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", ...embedHeaders() },
      body: JSON.stringify({ account: currentAccount() }),
    });
    // 501 = server has no DB configured, 401 = no prefs cookie -> nothing stored on server.
    if (res.ok || res.status === 501 || res.status === 401) {
      localStorage.removeItem(keyFor("ek.syncTimes"));
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** Delete all calendar subscription feeds for the current account (all children & kinds) from the server DB. */
export async function deleteAllRemoteCalendars(): Promise<boolean> {
  try {
    const res = await fetch("/api/calendar", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", ...embedHeaders() },
      body: JSON.stringify({ account: currentAccount(), all: true }),
    });
    return res.ok || res.status === 501 || res.status === 401;
  } catch {
    return false;
  }
}

/** Delete every account-linked record (preferences and calendar feeds) from the server DB. */
export async function deleteAllRemoteData(): Promise<boolean> {
  const [p, c] = await Promise.all([deleteRemotePrefs(), deleteAllRemoteCalendars()]);
  return p && c;
}
