// A tiny localStorage-backed store with a React hook, kept per account (account.ts). Stores made with `{ sync: true }` are also saved to the
// user's account (see sync.ts), so they follow them between devices. A synced store with `merge` combines a value from
// the server with its own instead of being replaced by it (e.g. a to-do list edited on two devices keeps both edits).
import { useSyncExternalStore } from "react";
import { keyFor } from "./account";

type Hook = (key: string, raw: string) => void;
interface Synced {
  /** Replace the value with one from the server or another tab (not written back). */
  adopt: (raw: string) => void;
  /** Merge a remote value in; returns the merged JSON. Only for stores with `merge`. */
  merge?: (raw: string) => string;
}
const writeHooks = new Set<Hook>();
const synced = new Map<string, Synced>();
/** sync.ts: called with the stored JSON after every local change to a synced store. */
export const onLocalWrite = (h: Hook) => void writeHooks.add(h);
/** sync.ts: replaces a synced store's value with one from the server (not written back). */
export const adopt = (key: string, raw: string) => synced.get(key)?.adopt(raw);
/** sync.ts: merges a server value into a mergeable store; null for stores that are replaced instead. */
export const mergeRemote = (key: string, raw: string): string | null => synced.get(key)?.merge?.(raw) ?? null;
export const syncedKeys = () => [...synced.keys()];

export function store<T>(key: string, initial: T, opts: { sync?: boolean; merge?: (local: T, remote: T) => T } = {}) {
  let value: T = (() => {
    try {
      const raw = localStorage.getItem(keyFor(key));
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  })();
  const listeners = new Set<() => void>();
  const save = (next: T) => {
    value = next;
    localStorage.setItem(keyFor(key), JSON.stringify(next));
    listeners.forEach((l) => l());
  };
  const parse = (raw: string): T | undefined => {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return undefined; // ignore a broken remote value
    }
  };
  if (opts.sync) {
    const { merge } = opts;
    synced.set(key, {
      adopt(raw) {
        const v = parse(raw);
        if (v !== undefined) save(v);
      },
      merge: merge
        ? (raw) => {
            const r = parse(raw);
            if (r === undefined) return JSON.stringify(value);
            const next = merge(value, r);
            const json = JSON.stringify(next);
            if (json !== JSON.stringify(value)) save(next);
            return json;
          }
        : undefined,
    });
  }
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
