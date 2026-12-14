// A tiny localStorage-backed store with a React hook. Stores made with `{ sync: true }` are also saved to the
// user's account (see sync.ts), so they follow them between devices.
import { useSyncExternalStore } from "react";

type Hook = (key: string, raw: string) => void;
const writeHooks = new Set<Hook>();
const adopters = new Map<string, (raw: string) => void>();
/** sync.ts: called with the stored JSON after every local change to a synced store. */
export const onLocalWrite = (h: Hook) => void writeHooks.add(h);
/** sync.ts: replaces a synced store's value with one from the server (not written back). */
export const adopt = (key: string, raw: string) => adopters.get(key)?.(raw);
export const syncedKeys = () => [...adopters.keys()];

export function store<T>(key: string, initial: T, opts: { sync?: boolean } = {}) {
  let value: T = (() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  })();
  const listeners = new Set<() => void>();
  const save = (next: T) => {
    value = next;
    localStorage.setItem(key, JSON.stringify(next));
    listeners.forEach((l) => l());
  };
  if (opts.sync)
    adopters.set(key, (raw) => {
      try {
        save(JSON.parse(raw) as T);
      } catch {
        /* ignore a broken remote value */
      }
    });
  return {
    get: () => value,
    set(next: T) {
      save(next);
      if (opts.sync) writeHooks.forEach((h) => h(key, JSON.stringify(next)));
    },
    use: () =>
      useSyncExternalStore(
        (l) => (listeners.add(l), () => listeners.delete(l)),
        () => value,
      ),
  };
}
