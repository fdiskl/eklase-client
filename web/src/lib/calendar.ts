// Getting events into the user's calendar: a file, a prefilled "new event" page (Google, Outlook), or a subscription that
// keeps itself up to date (functions/api/calendar.ts).
import { queryOptions } from "@tanstack/react-query";
import { currentAccount } from "./account";
import { ApiError, saveBlob } from "./api";
import { isoDate } from "./format";
import { nextDay, span, toIcs, ZONE, type CalEvent } from "./ics";
import { getDbConsent } from "./privacy";
import { embedHeaders } from "./telegram";

export const saveIcs = (events: CalEvent[], name: string) => saveBlob(new Blob([toIcs(events)], { type: "text/calendar;charset=utf-8" }), name);

// ---- One event: links that open a filled-in form. Neither service takes a reminder this way. ----

/** Long texts would make an address servers refuse. */
const short = (s = "") => (s.length > 1000 ? `${s.slice(0, 1000)}…` : s);

export const googleEvent = (e: CalEvent) =>
  `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: span(e).join("/"), ctz: ZONE, details: short(e.notes), location: e.location ?? "" })}`;

export function outlookEvent(e: CalEvent) {
  const day = e.date.slice(0, 10);
  const when: Record<string, string> = e.times
    ? { startdt: `${day}T${e.times[0]}:00`, enddt: `${day}T${e.times[1]}:00` }
    : { startdt: day, enddt: nextDay(day), allday: "true" };
  // Outlook shows "+" as it is, so spaces must be %20.
  const q = new URLSearchParams({ path: "/calendar/action/compose", rru: "addevent", subject: e.title, body: short(e.notes), ...when });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${q.toString().replaceAll("+", "%20")}`;
}

// ---- The subscriptions ----

export type FeedKind = "tests" | "lessons";
export const FEED_NAME: Record<FeedKind, string> = { tests: "Pārbaudes darbi", lessons: "Stundas" };
/** The secret in each feed's address; null while syncing it is off. */
export type Feeds = Record<FeedKind, string | null>;

async function call<T>(method: "GET" | "PUT" | "DELETE", query = "", body?: object): Promise<T> {
  const res = await fetch(`/api/calendar${query}`, {
    method,
    headers: { ...embedHeaders(), ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify({ ...body, account: currentAccount() }),
  });
  if (!res.ok) throw new ApiError(res.status, `HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** `child`: whose, `childScope()`. Always asked anew: the stored cache may be from before one was turned on or off. */
export const feedsQuery = (child: string) =>
  queryOptions({ queryKey: ["calendar-feeds", child], queryFn: () => call<Feeds>("GET", `?${new URLSearchParams({ child })}`), staleTime: 60 * 60_000, refetchOnMount: "always", retry: false });

/** Replace what is ahead in the feed. Answers with its token; null (nothing changed) when syncing is off and `create` isn't set. */
export const sendFeed = (child: string, kind: FeedKind, events: CalEvent[], create = false) => {
  const c = getDbConsent();
  if (!c.decided || !c.calendars) return Promise.resolve(null);
  return call<{ token: string | null }>("PUT", "", { child, kind, create, from: isoDate(new Date()), events }).then((r) => r.token);
};

export const stopFeed = (child: string, kind: FeedKind) => call<{ token: null }>("DELETE", "", { child, kind }).then((r) => r.token);

export function feedLinks(token: string, name: string) {
  const url = `${location.origin}/api/calendar/${token}.ics`;
  const webcal = url.replace(/^https?:/, "webcal:");
  return {
    url,
    webcal,
    google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
    outlook: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${encodeURIComponent(name)}`,
  };
}
