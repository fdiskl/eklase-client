// Saves the synced stores (theme, Today layout) to the account via /api/prefs and restores them on another device.
// localStorage stays the source the UI reads, so everything works offline and before the server answers. Per key the
// newest write wins; the time of the last local change is kept in `ek.syncTimes`. Failures are silent: the next
// change or login retries.
import { adopt, onLocalWrite, syncedKeys } from "./store";
import { applyAppearance } from "./theme";
import { embedHeaders } from "./telegram";

const TIMES = "ek.syncTimes";
const times = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(TIMES) ?? "{}");
  } catch {
    return {};
  }
};
const setTime = (key: string, t: number) => localStorage.setItem(TIMES, JSON.stringify({ ...times(), [key]: t }));

let enabled = false; // only while logged in
const timers = new Map<string, ReturnType<typeof setTimeout>>();

async function push(key: string, v: string, t: number) {
  await fetch("/api/prefs", {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...embedHeaders() },
    body: JSON.stringify({ key, v, t }),
  }).catch(() => {});
}

onLocalWrite((key, raw) => {
  const t = Date.now();
  setTime(key, t);
  if (!enabled) return;
  clearTimeout(timers.get(key));
  timers.set(key, setTimeout(() => void push(key, raw, t), 800));
});

/** Call once after login: adopt newer server values, upload local ones the server lacks or has older. */
export async function syncPrefs() {
  enabled = true;
  let remote: Record<string, { v: string; t: number }>;
  try {
    const res = await fetch("/api/prefs", { headers: embedHeaders() });
    if (!res.ok) return; // not configured, or no account cookie yet (log in again)
    remote = ((await res.json()) as { prefs: typeof remote }).prefs;
  } catch {
    return;
  }
  const local = times();
  let changed = false;
  for (const key of syncedKeys()) {
    const r = remote[key], lt = local[key] ?? 0;
    if (r && r.t > lt) {
      adopt(key, r.v);
      setTime(key, r.t);
      changed = true;
    } else if (lt > (r?.t ?? 0)) {
      const raw = localStorage.getItem(key);
      if (raw) void push(key, raw, lt);
    }
  }
  if (changed) applyAppearance();
}

export const stopSync = () => {
  enabled = false;
  timers.forEach(clearTimeout);
  timers.clear();
};
