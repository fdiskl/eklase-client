// Queries and derived data for the diary and the Today page. GET only.
import { queryOptions, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { ek } from "../../lib/api";
import { addDays, isoDate, parseDate, sameDay, startOfWeek, stripHtml } from "../../lib/format";
import { queryClient } from "../../lib/queries";
import type { DiaryDay, Lesson, ScheduledTest, TestScheduleDay, ThirdPartyEvent } from "./types";

// ---- Queries ----

export const weekQuery = (monday: Date) =>
  queryOptions({
    queryKey: ["diary", isoDate(monday)],
    queryFn: () => ek<DiaryDay[] | null>("/diary", { from: isoDate(monday), to: isoDate(addDays(monday, 6)) }).then((d) => d ?? []),
    staleTime: 2 * 60_000,
  });

/** One diary week (Mon–Sun). `monday` must be a Monday. */
export const useWeek = (monday: Date) => useQuery(weekQuery(monday));

export const prefetchWeek = (qc: QueryClient, monday: Date) => qc.prefetchQuery(weekQuery(monday));

/** Prefetch the weeks before and after `monday` once it has loaded. */
export function usePrefetchAround(monday: Date, ready: boolean) {
  const qc = useQueryClient();
  const key = isoDate(monday);
  useEffect(() => {
    if (!ready) return;
    const m = parseDate(key);
    prefetchWeek(qc, addDays(m, 7));
    prefetchWeek(qc, addDays(m, -7));
  }, [qc, key, ready]);
}

const orEmpty = (d: TestScheduleDay[] | null) => d ?? [];

/** How many weeks ahead the diary is searched for tests when the test schedule is empty. */
const DIARY_TEST_WEEKS = 4;

/**
 * Upcoming tests from the diary: lessons whose planned topic the teacher marked as a test. For accounts whose
 * /test-schedules comes back empty (it's empty without the Ģimenes komplekts, and at schools that don't keep it).
 * Uses the diary's own week entries, so the weeks Today and the diary show cost nothing extra.
 */
async function testsFromDiary(qc: QueryClient): Promise<TestScheduleDay[]> {
  const monday = startOfWeek(new Date());
  const weeks = await Promise.all(
    Array.from({ length: DIARY_TEST_WEEKS }, (_, i) => qc.fetchQuery(weekQuery(addDays(monday, 7 * i))).catch(() => [] as DiaryDay[])),
  );
  const today = isoDate(new Date());
  return weeks.flat().flatMap((d) => {
    if (d.date.slice(0, 10) < today) return [];
    const tests: ScheduledTest[] = (d.lessons ?? []).flatMap((l) => {
      const planned = l.scheduledTests?.[0]?.description;
      const topic = (l.lessonSubjects ?? []).find((x) => x.isTest);
      if (isNoLesson(l.classJournalName) || (!planned && !topic)) return [];
      return [{ discipline: { name: l.classJournalName }, description: planned ?? topic!.value, lessonNumberInDiary: l.lessonNumber, lastModification: topic?.lastModification }];
    });
    return tests.length ? [{ date: d.date, scheduledTests: tests }] : [];
  });
}

/** Upcoming tests (same cache entry as the tests page). Optional data: callers treat an error as "no schedule". */
export const testScheduleQuery = queryOptions({
  queryKey: ["tests", "schedule"],
  queryFn: async () => {
    const schedule = await ek<TestScheduleDay[] | null>("/test-schedules");
    if (schedule?.some((d) => d.scheduledTests?.length)) return schedule;
    return testsFromDiary(queryClient);
  },
  staleTime: 10 * 60_000,
});

export const useTestSchedules = () => useQuery({ ...testScheduleQuery, select: orEmpty });

/** Warm the Today page and the diary: last, this and next week, and the test schedule. */
export function prefetchWeeks(qc: QueryClient, now = new Date()) {
  const monday = startOfWeek(now);
  return Promise.all([
    prefetchWeek(qc, addDays(monday, -7)),
    prefetchWeek(qc, monday),
    prefetchWeek(qc, addDays(monday, 7)),
    qc.prefetchQuery(testScheduleQuery),
  ]);
}

// ---- Derived ----

/** "--" (or empty) subject: a timetable slot without a lesson. */
export const isNoLesson = (name: string | null | undefined) => !name || /^[-–\s]*$/.test(name);

export const lessonsOf = (d: DiaryDay) => d.lessons ?? [];

/** A day worth showing: lessons, notes or behaviour entries. */
export const hasContent = (d: DiaryDay) =>
  realLessons(d).length > 0 || !!d.diaryNotes?.length || !!d.behaviourEntries?.length;

/** Lessons that actually take place (not "--" slots). */
export const realLessons = (d: DiaryDay) => lessonsOf(d).filter((l) => !isNoLesson(l.classJournalName));

/** A school day: not marked empty and has at least one real lesson. */
export const isSchoolDay = (d: DiaryDay) => !d.isEmptyDay && realLessons(d).length > 0;

/** Plain text from HTML, keeping a space between paragraphs and lines (stripHtml glues them together). */
export const plainText = (html: string | null | undefined) =>
  stripHtml(html?.replace(/<\/(p|div|li|h[1-6]|tr)>|<br\s*\/?>/gi, "$& "));

/** Plain-text topic of a lesson (joined lesson subjects). */
export const topicText = (l: Lesson) =>
  (l.lessonSubjects ?? [])
    .map((s) => plainText(s.value?.text))
    .filter(Boolean)
    .join(" ");

/** Test from the published test schedule that matches this lesson (same day and period). */
export function scheduledTestFor(schedule: TestScheduleDay[] | undefined, date: string, l: Lesson): ScheduledTest | undefined {
  if (!schedule || l.lessonNumber == null) return undefined;
  const day = schedule.find((s) => sameDay(parseDate(s.date), parseDate(date)));
  return day?.scheduledTests?.find((t) => t.lessonNumberInDiary === l.lessonNumber && sameSubject(t.discipline.name, l.classJournalName));
}

const norm = (s: string) => s.toLocaleLowerCase("lv").replace(/\s+/g, " ").trim();
export const sameSubject = (a: string, b: string) => norm(a) === norm(b) || norm(b).startsWith(norm(a)) || norm(a).startsWith(norm(b));

/** Is this lesson a test (pārbaudes darbs)? */
export const isTestLesson = (l: Lesson, scheduled?: ScheduledTest) =>
  !!scheduled ||
  (l.lessonSubjects ?? []).some((s) => s.isTest) ||
  !!l.scheduledTests?.length ||
  (l.evaluations ?? []).some((e) => e.lesson?.isTest);

/** "311. kab.", or a named room as it is ("Sporta zāle"). */
export const roomLabel = (l: Lesson) => {
  const r = l.roomNumber?.trim();
  return r && /^\d+\S*$/.test(r) ? `${r.replace(/\.$/, "")}. kab.` : r || undefined;
};

/** "pirmdien", "otrdien" … (when-form of the weekday). */
export function weekdayWhen(d: Date) {
  return ["svētdien", "pirmdien", "otrdien", "trešdien", "ceturtdien", "piektdien", "sestdien"][d.getDay()];
}

/** "Pr", "Ot" … "Sv" — the short forms printed in paper diaries. */
export const weekdayAbbr = (d: Date) => ["Sv", "Pr", "Ot", "Tr", "Ce", "Pk", "Se"][d.getDay()];

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Outside-system assignments of a lesson that haven't been deleted. */
export const eventsOf = (l: Lesson) => (l.thirdPartyEvents ?? []).filter((e) => !e.isDeleted);

/** Absolute link for an event: E-klase gives a path on my.e-klase.lv that signs in to the other system and goes on. */
export const eventUrl = (e: ThirdPartyEvent) => (e.url ? new URL(e.url, "https://my.e-klase.lv").href : null);
