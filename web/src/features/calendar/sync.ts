// Tests, homework and lessons as calendar events, and keeping the user's calendar subscriptions up to date with them.
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { feedsQuery, sendFeed, type FeedKind } from "../../lib/calendar";
import { childScope } from "../../lib/children";
import { addDays, isoDate, startOfWeek, stripHtml } from "../../lib/format";
import type { CalEvent } from "../../lib/ics";
import { useBells, type BellSchedule } from "../../lib/local";
import { isTestLesson, plainText, realLessons, roomLabel, scheduledTestFor, topicText, useTestSchedules, weekQuery } from "../diary/data";
import type { DiaryDay, HomeTask, TestScheduleDay } from "../diary/types";
import { daysFromToday, useSchedule } from "../tests/data";
import type { UpcomingTest } from "../tests/types";

const at = (bells: BellSchedule, n: number | null | undefined) => (n && bells[n]) || null;

/** A test at its lesson's time (else the whole day), with a reminder the day before. */
export const testEvent = (t: UpcomingTest, bells: BellSchedule): CalEvent => ({
  key: `test|${t.key}`,
  title: `${t.subject}: pārbaudes darbs`,
  date: t.date.slice(0, 10),
  times: at(bells, t.lessonNumber),
  notes: stripHtml(t.description?.text) || undefined,
  remind: 24,
});

/** Homework at the lesson it is due for. */
export const homeworkEvent = (h: HomeTask, bells: BellSchedule): CalEvent => ({
  key: `homework|${h.id}`,
  title: `${h.journalName}: mājasdarbs`,
  date: h.lessonDate.slice(0, 10),
  times: at(bells, h.lessonNumberInDiary),
  notes: plainText(h.task?.text) || (h.task?.attachments?.length ? "Uzdevums pielikumā" : undefined),
  remind: 24,
});

/** Lessons that have a time: without one it would be a whole-day event, more noise than help. */
export const lessonEvents = (days: DiaryDay[], schedule: TestScheduleDay[] | undefined, bells: BellSchedule): CalEvent[] =>
  days.flatMap((d) =>
    realLessons(d).flatMap((l) => {
      const times = at(bells, l.lessonNumber);
      if (!times) return [];
      const date = d.date.slice(0, 10);
      const test = isTestLesson(l, scheduledTestFor(schedule, d.date, l));
      return [{ key: `lesson|${date}|${l.lessonNumber}|${l.classJournalName}`, title: test ? `${l.classJournalName} (pārbaudes darbs)` : l.classJournalName, date, times, location: roomLabel(l), notes: topicText(l).slice(0, 500) || undefined }];
    }),
  );

interface Events {
  /** Undefined until all of them are known. */
  events?: CalEvent[];
  /** When the oldest part was fetched. */
  at: number;
}

/** Every upcoming test. */
export function useTestEvents(): Events {
  const q = useSchedule();
  const bells = useBells();
  return { events: q.data?.filter((t) => daysFromToday(t.date) >= 0).map((t) => testEvent(t, bells)), at: q.dataUpdatedAt };
}

const WEEKS = 3;

/** Lessons from today on, this week and the next two. */
export function useLessonEvents(): Events {
  const now = new Date();
  const monday = startOfWeek(now);
  const weeks = useQueries({ queries: Array.from({ length: WEEKS }, (_, i) => weekQuery(addDays(monday, 7 * i))) });
  const schedule = useTestSchedules().data;
  const bells = useBells();
  const days = weeks.every((w) => w.data) ? weeks.flatMap((w) => w.data!).filter((d) => d.date.slice(0, 10) >= isoDate(now)) : undefined;
  return { events: days && lessonEvents(days, schedule, bells), at: Math.min(...weeks.map((w) => w.dataUpdatedAt)) };
}

const LOADED = Date.now();
/** What this page load has sent, by child and kind. */
const sent = new Map<string, string>();

function useSend(kind: FeedKind, token: string, { events, at }: Events) {
  const qc = useQueryClient();
  const child = childScope();
  const json = events && JSON.stringify(events);
  // `at` changes with every refetch; only whether it is new enough matters, or a busy page would keep putting it off.
  const fresh = at >= LOADED;
  useEffect(() => {
    // Not what was restored from the cache: another device may have sent something newer.
    const id = `${child}|${kind}`;
    if (!json || !fresh || sent.get(id) === token + json) return;
    // Bell times and a corrected schedule arrive one after another: send once.
    const timer = setTimeout(async () => {
      // A diary week that failed to load would make its tests (without the paid schedule) or changes seem gone.
      if (qc.getQueryCache().findAll({ queryKey: ["diary"] }).some((q) => q.state.status === "error")) return;
      try {
        const now = await sendFeed(child, kind, JSON.parse(json) as CalEvent[]);
        sent.set(id, token + json);
        // Turned off on another device.
        if (now !== token) qc.setQueryData(feedsQuery(child).queryKey, (f) => f && { ...f, [kind]: now });
      } catch {
        /* the next change or visit sends it */
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, [qc, child, kind, token, json, fresh]);
}

function SyncTests({ token }: { token: string }) {
  useSend("tests", token, useTestEvents());
  return null;
}
function SyncLessons({ token }: { token: string }) {
  useSend("lessons", token, useLessonEvents());
  return null;
}

/** The subscriptions of whoever is on screen. */
export const useFeeds = () => useQuery(feedsQuery(childScope()));

export { SyncLessons, SyncTests };
