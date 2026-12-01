// Queries and derived data for the diary and the Today page. GET only.
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { ek } from "../../lib/api";
import { addDays, dayMonthShort, isoDate, parseDate, sameDay, stripHtml } from "../../lib/format";
import type { DiaryDay, EvaluationsSummary, Lesson, ScheduledTest, TestScheduleDay } from "./types";

// ---- Queries ----

const weekQuery = (monday: Date) => ({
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

/** Upcoming tests. Optional data: callers treat an error as "no schedule". */
export const useTestSchedules = () =>
  useQuery({
    queryKey: ["test-schedules"],
    queryFn: () => ek<TestScheduleDay[] | null>("/test-schedules").then((d) => d ?? []),
    staleTime: 10 * 60_000,
  });

export const useEvaluationsSummary = () =>
  useQuery({ queryKey: ["evaluations", "summary"], queryFn: () => ek<EvaluationsSummary | null>("/evaluations/summary") });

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

/** "pirmdien", "otrdien" … (when-form of the weekday). */
export function weekdayWhen(d: Date) {
  return ["svētdien", "pirmdien", "otrdien", "trešdien", "ceturtdien", "piektdien", "sestdien"][d.getDay()];
}

/** "Pr", "Ot" … "Sv" — the short forms printed in paper diaries. */
export const weekdayAbbr = (d: Date) => ["Sv", "Pr", "Ot", "Tr", "Ce", "Pk", "Se"][d.getDay()];

/** "rīt", "parīt", or "Ot 8. dec." — short enough for a row's trailing slot. */
export function shortDay(iso: string, now = new Date()) {
  const d = parseDate(iso);
  if (sameDay(d, addDays(now, 1))) return "rīt";
  if (sameDay(d, addDays(now, 2))) return "parīt";
  return `${weekdayAbbr(d)} ${dayMonthShort(d)}`;
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
