// Whose things are in this browser's localStorage. Everything the app keeps there is stored under the signed-in E-klase
// account ("ek.widgets@<account>"), so notes, looks and settings never show up in, or get uploaded to, another account
// that signs in on the same device (a parent and a child sharing a computer). The account is an opaque id from the
// server (functions/_prefs.ts); it changes only with a page load, so nothing of the previous account stays in memory.
const ACCOUNT = "ek.account";
const PROFILE = "ek.profile";
/** Signed out: whatever is stored now belongs to nobody. */
const NOBODY = "-";
/** Where a key is stored for the signed-out page (nobody's account). */
export const signedOutKey = (key: string) => `${key}@${NOBODY}`;
const TIMES = "ek.syncTimes";

/** Null: data from before accounts were kept apart, not yet known to be anyone's. */
let account = localStorage.getItem(ACCOUNT);

export const currentAccount = () => account;

/** Where `key` is stored for the account in use. */
export const keyFor = (key: string) => (account === null ? key : `${key}@${account}`);

/** The app's name for a stored key, or null if it is another account's. */
export function ownKey(stored: string): string | null {
  if (account === null) return stored.includes("@") ? null : stored;
  const end = `@${account}`;
  return stored.endsWith(end) ? stored.slice(0, -end.length) : null;
}

/** Keys from before accounts were kept apart. */
const oldKeys = () => Object.keys(localStorage).filter((k) => k.startsWith("ek.") && !k.includes("@") && !k.startsWith("ek.mock") && k !== ACCOUNT && k !== PROFILE);

function takeOld(id: string) {
  for (const k of oldKeys()) {
    const own = `${k}@${id}`;
    if (localStorage.getItem(own) === null) localStorage.setItem(own, localStorage.getItem(k)!);
    localStorage.removeItem(k);
  }
}

/** Someone signed in. Reloads the page (and returns true) if it is not the account whose things are loaded. */
export function openAccount(id: string): boolean {
  if (id === account) return false;
  localStorage.setItem(ACCOUNT, id);
  location.reload();
  return true;
}

/** Signed out: start over with nobody's things. */
export function closeAccount() {
  localStorage.setItem(ACCOUNT, NOBODY);
  location.replace("/");
}

/**
 * The server says who is signed in, and when each of their settings was last saved. Returns true if the page is
 * reloading, because what is loaded isn't (all of) theirs.
 */
export function checkAccount(id: string, saved: Record<string, { t: number }>): boolean {
  if (account === null) {
    // Signed in since before accounts were kept apart: what's here is what they have been using.
    takeOld(id);
    account = id;
    localStorage.setItem(ACCOUNT, id);
    return false;
  }
  if (id !== account) return openAccount(id);
  // Old data and a new login. It is theirs only if this device last saved a setting at the very moment their account
  // has on record. Otherwise it stays put, unused, until its owner signs in.
  try {
    const old = JSON.parse(localStorage.getItem(TIMES) ?? "{}") as Record<string, number>;
    if (Object.entries(old).some(([k, t]) => saved[k]?.t === t)) {
      takeOld(id);
      location.reload();
      return true;
    }
  } catch {
    /* unreadable: leave it */
  }
  return false;
}

// Another tab signed in as someone else, or out: this tab must not go on showing, or saving, the previous account.
window.addEventListener("storage", (e) => {
  if (e.key === ACCOUNT && e.newValue !== account) location.reload();
});

/** For a server that gives no account id (settings sync not set up): one made from the username. */
export async function idFromUsername(username: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`noteklase:${username.trim().toLowerCase()}`));
  return `u${[...new Uint8Array(hash)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}
