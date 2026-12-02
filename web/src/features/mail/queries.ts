// Reading mail. Nothing here writes: in particular PATCH /mail/messages/read is never called, so opening a message
// doesn't mark it as read. Writing is in letter.ts.
import { useInfiniteQuery, useQueries, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { ApiError, ek } from "../../lib/api";
import type { FolderType, GroupMember, MailFolder, MailMessage, Recipient, RecipientGroup } from "./types";

export const PAGE_SIZE = 20;

export const useFolders = () =>
  useQuery({ queryKey: ["mail", "folders"], queryFn: () => ek<MailFolder[]>("/mail/folders"), staleTime: 60 * 60_000 });

/** All ids in a folder, newest first. */
export const useFolderIds = (folder: FolderType) =>
  useQuery({
    queryKey: ["mail", "ids", folder],
    queryFn: async () => (await ek<number[] | null>("/mail/message-ids", { "request.folderType": folder })) ?? [],
  });

const fetchChunk = async (ids: number[]) => {
  if (!ids.length) return [];
  const msgs = (await ek<MailMessage[] | null>("/mail/messages", { commaSeparatedIds: ids.join(",") })) ?? [];
  // Keep the ids' order (newest first) whatever order the API returns.
  const byId = new Map(msgs.map((m) => [m.id, m]));
  return ids.map((id) => byId.get(id)).filter((m): m is MailMessage => !!m);
};

/** Messages of a folder, loaded in chunks of 20 from the id list. */
export function useFolderMessages(folder: FolderType, ids: number[] | undefined) {
  return useInfiniteQuery({
    // The id list's identity is part of the key, so a refreshed folder starts over cleanly.
    queryKey: ["mail", "list", folder, ids ? `${ids.length}:${ids[0] ?? ""}` : "none"],
    enabled: !!ids,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => fetchChunk((ids ?? []).slice(pageParam, pageParam + PAGE_SIZE)),
    getNextPageParam: (_last, _all, offset) => (ids && offset + PAGE_SIZE < ids.length ? offset + PAGE_SIZE : undefined),
  });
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

/** Everyone the user may write to, by group. Loaded when the recipient picker opens. */
export function useRecipientGroups(studyYearId: number | undefined, enabled: boolean) {
  const on = enabled && studyYearId !== undefined;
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
