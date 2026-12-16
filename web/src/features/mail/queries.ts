// Reading mail. The one write here is PATCH /mail/messages/read when an unread message is opened (useMarkRead).
// Writing letters is in letter.ts.
import { infiniteQueryOptions, queryOptions, useInfiniteQuery, useQueries, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { ApiError, ek, ekWrite } from "../../lib/api";
import type { FolderType, GroupMember, MailFolder, MailMessage, Recipient, RecipientGroup } from "./types";

export const PAGE_SIZE = 20;

const foldersQuery = queryOptions({ queryKey: ["mail", "folders"], queryFn: () => ek<MailFolder[]>("/mail/folders"), staleTime: 60 * 60_000 });

export const useFolders = () => useQuery(foldersQuery);

/** All ids in a folder, newest first. */
const idsQuery = (folder: FolderType) =>
  queryOptions({
    queryKey: ["mail", "ids", folder],
    queryFn: async () => (await ek<number[] | null>("/mail/message-ids", { "request.folderType": folder })) ?? [],
  });

export const useFolderIds = (folder: FolderType) => useQuery(idsQuery(folder));

const fetchChunk = async (ids: number[]) => {
  if (!ids.length) return [];
  const msgs = (await ek<MailMessage[] | null>("/mail/messages", { commaSeparatedIds: ids.join(",") })) ?? [];
  // Keep the ids' order (newest first) whatever order the API returns.
  const byId = new Map(msgs.map((m) => [m.id, m]));
  return ids.map((id) => byId.get(id)).filter((m): m is MailMessage => !!m);
};

/** Messages of a folder, loaded in chunks of 20 from the id list. */
const messagesQuery = (folder: FolderType, ids: number[] | undefined) =>
  infiniteQueryOptions({
    // The id list's identity is part of the key, so a refreshed folder starts over cleanly.
    queryKey: ["mail", "list", folder, ids ? `${ids.length}:${ids[0] ?? ""}` : "none"],
    enabled: !!ids,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => fetchChunk((ids ?? []).slice(pageParam, pageParam + PAGE_SIZE)),
    getNextPageParam: (_last, _all, offset: number) => (ids && offset + PAGE_SIZE < ids.length ? offset + PAGE_SIZE : undefined),
  });

export const useFolderMessages = (folder: FolderType, ids: number[] | undefined) => useInfiniteQuery(messagesQuery(folder, ids));

/** Warm a folder (the inbox by default): its id list and first page of messages, full bodies included. */
export async function prefetchMail(qc: QueryClient, folder: FolderType = "standardType_fmft_inbox") {
  void qc.prefetchQuery(foldersQuery);
  // Fetch the ids when stale, so the list's key (derived from them) matches what the page will ask for.
  await qc.prefetchQuery(idsQuery(folder));
  const ids = qc.getQueryData(idsQuery(folder).queryKey);
  if (ids) await qc.prefetchInfiniteQuery(messagesQuery(folder, ids));
}

/** Look a message up in any loaded folder list. */
function findLoaded(qc: QueryClient, id: number): MailMessage | undefined {
  for (const [, data] of qc.getQueriesData<InfiniteData<MailMessage[]>>({ queryKey: ["mail", "list"] })) {
    for (const page of data?.pages ?? []) {
      const m = page.find((x) => x.id === id);
      if (m) return m;
    }
  }
}

/**
 * One message. The list already holds full bodies, so a message opened from the list is shown from
 * cache and GET /mail/messages/{id} is only used for direct links. That also avoids any chance of the
 * GET changing the read state on the server.
 */
export function useMessage(id: number | null) {
  const qc = useQueryClient();
  const loaded = id === null ? undefined : findLoaded(qc, id);
  const q = useQuery({
    queryKey: ["mail", "message", id],
    queryFn: () => ek<MailMessage>(`/mail/messages/${id}`),
    enabled: id !== null && !loaded,
  });
  return { ...q, data: loaded ?? q.data, isPending: !loaded && q.isPending, isError: !loaded && q.isError };
}

const UNREAD: FolderType = "standardType_fmft_unread";
const asRead = (m: MailMessage): MailMessage => (m.status === "unread" ? { ...m, status: "read" } : m);

/**
 * Mark an opened unread message as read, in E-klase and in every cached list, so its mark goes away at once.
 * In the "Nelasītās" folder the message stays listed until that folder is next loaded, so the list doesn't jump.
 */
export function useMarkRead(m: MailMessage | undefined, folder: FolderType) {
  const qc = useQueryClient();
  const id = m?.status === "unread" ? m.id : null;
  useEffect(() => {
    if (id === null) return;
    qc.setQueriesData<InfiniteData<MailMessage[]>>({ queryKey: ["mail", "list"] }, (d) => d && { ...d, pages: d.pages.map((p) => p.map((x) => (x.id === id ? asRead(x) : x))) });
    qc.setQueryData<MailMessage>(["mail", "message", id], (x) => x && asRead(x));
    if (folder !== UNREAD) qc.setQueryData<number[]>(["mail", "ids", UNREAD], (ids) => ids?.filter((x) => x !== id));
    ekWrite("PATCH", "/mail/messages/read", { messageIds: [id] })
      .catch(() => {
        // Not marked on the server after all: show it as unread again.
        void qc.invalidateQueries({ queryKey: ["mail"] });
      })
      .finally(() => {
        if (folder !== UNREAD) void qc.invalidateQueries({ queryKey: ["mail", "ids", UNREAD], refetchType: "none" });
      });
  }, [id, folder, qc]);
}

/** Recipients loaded separately. Returns null when the school hides them (403). */
export function useRecipients(m: MailMessage | undefined) {
  const rd = m?.recipientsData;
  return useQuery({
    queryKey: ["mail", "recipients", m?.id],
    enabled: !!m && !!rd && rd.loadRecipientsSeparately && !rd.hideRecipients,
    retry: false,
    queryFn: async () => {
      try {
        return (await ek<Recipient[] | null>(`/mail/messages/${m!.id}/recipients`)) ?? [];
      } catch (e) {
        if (e instanceof ApiError && (e.status === 403 || e.status === 404)) return null;
        throw e;
      }
    },
  });
}

/** Everyone the user may write to, by group. Loaded as soon as the composer opens, so the list is ready when the
 * recipient picker is. Kept for the session (staleTime: Infinity). */
export function useRecipientGroups(studyYearId: number | undefined) {
  const on = studyYearId !== undefined;
  const groups = useQuery({
    queryKey: ["mail", "groups", studyYearId],
    enabled: on,
    staleTime: Infinity,
    queryFn: async () => (await ek<RecipientGroup[] | null>("/mail/recipient-groups", { studyYearId })) ?? [],
  });
  const members = useQueries({
    queries: (groups.data ?? []).map((g) => ({
      queryKey: ["mail", "members", studyYearId, g.id],
      enabled: on,
      staleTime: Infinity,
      queryFn: async () => {
        const list = (await ek<GroupMember[] | null>(`/mail/recipient-groups/${g.id}/members`, { studyYearId })) ?? [];
        // The API repeats people.
        return [...new Map(list.map((m) => [m.id, m])).values()];
      },
    })),
  });
  return { groups, members };
}
