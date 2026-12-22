// Keeps the query cache in IndexedDB, so a reload or a reopened tab shows the last data at once and refreshes it in
// the background (everything restored is stale, so it refetches on use). Only successful queries are stored.
// The cache holds the student's grades and mail, so it is wiped on logout and whenever the session turns out to be gone.
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import type { Persister, PersistQueryClientOptions } from "@tanstack/react-query-persist-client";
import { del, get, set } from "idb-keyval";
import { currentAccount } from "./account";
import { getProfile } from "./api";
import { forgetChanges } from "./changes";

const KEY = "ek.cache";

/** How long a stored cache is still worth showing. Queries must live at least this long in memory too (gcTime). */
export const MAX_AGE = 7 * 24 * 60 * 60_000;

const stored = createAsyncStoragePersister({
  // IndexedDB stores objects as they are: no JSON round trip.
  storage: { getItem: get, setItem: set, removeItem: del },
  key: KEY,
  serialize: (x) => x as unknown as string,
  deserialize: (x) => x as unknown as ReturnType<typeof JSON.parse>,
  throttleTime: 2000,
});

/** Whose data a stored cache holds. Written with it, so one child's is never shown under another's name. */
const tag = () => {
  const p = getProfile();
  return `|${currentAccount() ?? ""}|${p ? `${p.profileId}:${p.classId}` : ""}`;
};
export const persister: Persister = {
  removeClient: stored.removeClient,
  // Tagged here, at once: the write itself waits its turn, and the profile may change meanwhile.
  persistClient: (c) => stored.persistClient({ ...c, buster: c.buster + tag() }),
  async restoreClient() {
    const c = await stored.restoreClient();
    return c?.buster.endsWith(tag()) ? { ...c, buster: c.buster.slice(0, -tag().length) } : undefined;
  },
};

export const persistOptions: Omit<PersistQueryClientOptions, "queryClient"> = {
  persister,
  maxAge: MAX_AGE,
  // Bump when a stored shape changes in a way old data would break.
  buster: "1",
};

/** Delete the stored cache (logout, expired session). */
export const forgetCache = () => {
  forgetChanges();
  return del(KEY).catch(() => {});
};
