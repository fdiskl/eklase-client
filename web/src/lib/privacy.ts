// Per-account, device-local consent for everything Noteklase can store in the server database
// (`prefs`, `class_stats`, `calendars`). Kept strictly in localStorage (never auto-synced), so choosing
// "store nothing in the DB" never writes anything to the DB.
import { checkAccount, currentAccount, keyFor, ownKey } from "./account";
import { store } from "./store";
import { embedHeaders } from "./telegram";

export interface DbConsent {
  /** False on first login until the user confirms their choices. Nothing is written to the DB while false. */
  decided: boolean;
  /** Sync theme, Today layout, notes, to-dos, goals, menu, subject colours and login-page choice across devices (`prefs`). */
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
  const choice = { ...consentStore.get(), ...patch, decided: true };
  consentStore.set(choice);
  if (choice.prefs || choice.classStats || choice.calendars) void saveRemoteDbConsent(choice);
}

export function saveDbConsent(choice: Omit<DbConsent, "decided">) {
  const consent = { decided: true, ...choice };
  consentStore.set(consent);
  if (choice.prefs || choice.classStats || choice.calendars) void saveRemoteDbConsent(consent);
}

const validDbConsent = (value: unknown): value is DbConsent => {
  if (!value || typeof value !== "object") return false;
  const c = value as Partial<DbConsent>;
  return typeof c.decided === "boolean"
    && typeof c.prefs === "boolean"
    && typeof c.classStats === "boolean"
    && typeof c.calendars === "boolean";
};

/** Load an account-saved consent choice before deciding whether to show the first-login prompt. */
export async function resolveDbConsent(): Promise<boolean> {
  if (consentStore.get().decided) return true;
  try {
    const res = await fetch("/api/prefs", { headers: embedHeaders() });
    if (!res.ok) return false;
    const body = await res.json() as { account?: string; prefs?: Record<string, { v: string; t: number }> };
    if (!body.account || checkAccount(body.account, body.prefs ?? {}) || body.account !== currentAccount()) return false;
    const prefs = body.prefs ?? {};
    const saved = prefs[KEY];
    if (saved) {
      try {
        const choice = JSON.parse(saved.v) as unknown;
        if (validDbConsent(choice) && choice.decided) {
          consentStore.set({
            decided: true,
            prefs: choice.prefs,
            classStats: choice.classStats,
            calendars: choice.calendars,
          });
          return true;
        }
      } catch {
        // Older accounts may have synced preferences without a valid consent record.
      }
    }

    // Existing synced preferences mean this account already opted in to server storage.
    if (Object.keys(prefs).some((key) => key !== KEY)) {
      const choice = { decided: true, prefs: true, classStats: false, calendars: false };
      consentStore.set(choice);
      void saveRemoteDbConsent(choice);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function saveRemoteDbConsent(choice: DbConsent): Promise<boolean> {
  try {
    const res = await fetch("/api/prefs", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...embedHeaders() },
      body: JSON.stringify({
        key: "ek.dbConsent",
        v: JSON.stringify(choice),
        t: Date.now(),
        account: currentAccount(),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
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
