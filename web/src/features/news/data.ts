// School news, surveys and video meetings. Every school seen so far answers these with an empty list, so the shapes come
// from E-klase's own site (docs/API.md §9–10), not from real answers: treat every field as optional.
import { queryOptions, useQuery, type QueryClient } from "@tanstack/react-query";
import { ApiError, ek } from "../../lib/api";
import type { Attachment, RichText } from "../../lib/types";

export interface NewsItem {
  id?: number;
  title?: string | null;
  body?: string | null;
  isImportant?: boolean;
  lastModificationDate?: string | null;
  attachments?: Attachment[] | null;
}

export interface Survey {
  id: number;
  title?: string | null;
  authorName?: string | null;
  timePublished?: string | null;
  timeEnded?: string | null;
  status?: string;
  currentUserStatus?: string;
}

export interface Meeting {
  id: number;
  subject?: RichText | null;
  timePeriod?: { from: string; to: string } | null;
  organizer?: { firstName?: string; lastName?: string } | null;
  meetingStatus?: string;
  url?: string | null;
  isSingleSignOn?: boolean;
}

/** A list some profiles may not open (403) or schools don't have (404): then it's empty, not an error. */
const list = <T,>(path: string) =>
  queryOptions({
    queryKey: ["news", path],
    queryFn: async () => {
      try {
        const d = await ek<T[] | null>(path);
        return Array.isArray(d) ? d : [];
      } catch (e) {
        if (e instanceof ApiError && (e.status === 403 || e.status === 404)) return [];
        throw e;
      }
    },
    staleTime: 30 * 60_000,
  });

const newsQuery = list<NewsItem>("/news");
const surveysQuery = list<Survey>("/surveys");
const meetingsQuery = list<Meeting>("/video-meetings");

export const prefetchNews = (qc: QueryClient) => Promise.all([qc.prefetchQuery(newsQuery), qc.prefetchQuery(surveysQuery), qc.prefetchQuery(meetingsQuery)]);

export const useNews = () => useQuery(newsQuery);
export const useSurveys = () => useQuery(surveysQuery);
export const useMeetings = () => useQuery(meetingsQuery);

/** Whether the school puts anything here at all; the menu shows the page only then. Reads the warmed-up cache. */
export function useHasNews(): boolean {
  const off = { enabled: false } as const;
  const a = useQuery({ ...newsQuery, ...off }).data;
  const b = useQuery({ ...surveysQuery, ...off }).data;
  const c = useQuery({ ...meetingsQuery, ...off }).data;
  return !!(a?.length || b?.length || c?.length);
}

export const isOpen = (s: Survey) => s.status === "ssid_Active" && s.currentUserStatus !== "srid_Finished" && (!s.timeEnded || new Date(s.timeEnded) > new Date());
export const isAhead = (m: Meeting) => m.meetingStatus !== "deleted" && m.meetingStatus !== "ended" && (!m.timePeriod || new Date(m.timePeriod.to) > new Date());
