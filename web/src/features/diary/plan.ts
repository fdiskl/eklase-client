// Time-aware helpers shared by the diary and the Today page: lesson state against the bell schedule,
// homework by the lesson it's due for, and a ticking clock.
import { useEffect, useState } from "react";
import { dayMonthShort, fullDate, isoDate, parseDate, sameDay, startOfDay, stripHtml } from "../../lib/format";
import type { BellSchedule } from "../../lib/local";
import { cap, isTestLesson, lessonsOf, realLessons, scheduledTestFor, weekdayAbbr, weekdayWhen } from "./data";
import type { DiaryDay, HomeTask, Lesson, OpenLesson, TestScheduleDay } from "./types";

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const minOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** Is a bell schedule set? */
export const hasBells = (b: BellSchedule) => Object.keys(b).length > 0;

/** ["08:30", "10:00"] of a run of lessons, or null when the bells aren't known. */
export function runTimes(b: BellSchedule, run: Lesson[]): [string, string] | null {
  const first = run[0].lessonNumber;
  const last = run[run.length - 1].lessonNumber;
  return first != null && last != null && b[first] && b[last] ? [b[first][0], b[last][1]] : null;
}

/** When a school day starts and ends, or null when the bells aren't known. */
export const dayTimes = (b: BellSchedule, d: DiaryDay) => {
  const all = orderedLessons(d).filter((l) => l.lessonNumber != null);
  return all.length ? runTimes(b, all) : null;
};

export type LessonState = "past" | "current" | "upcoming";

/** Where a lesson of *today* stands at `now`. Null when its number has no bell times. */
export function lessonState(b: BellSchedule, n: number | undefined, now: Date): LessonState | null {
  if (n == null || !b[n]) return null;
  const [s, e] = b[n].map(toMin);
  const m = minOf(now);
  return m >= e ? "past" : m >= s ? "current" : "upcoming";
}

/** "12 min" / "1 h 5 min" */
export function duration(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Real lessons of a day in timetable order. */
export const orderedLessons = (d: DiaryDay) =>
  [...realLessons(d)].sort((a, b) => (a.lessonNumber ?? 99) - (b.lessonNumber ?? 99));

/** Whole days from today to `d` (0 = today, 1 = tomorrow, negative = past). */
export const daysFrom = (d: Date | string, now = new Date()) =>
  Math.round((startOfDay(typeof d === "string" ? parseDate(d) : d).getTime() - startOfDay(now).getTime()) / 86_400_000);

/** "šodien", "rīt", "parīt", "Ce, 10. dec." */
export function dueLabel(d: Date | string, now = new Date()) {
  const n = daysFrom(d, now);
  if (n === 0) return "šodien";
  if (n === 1) return "rīt";
  if (n === 2) return "parīt";
  const date = typeof d === "string" ? parseDate(d) : d;
  return `${weekdayAbbr(date)}, ${dayMonthShort(date)}`;
}

/** "Šodien", "Rīt", "Pirmdien", or the full date. */
export function dayTitle(iso: string, now: Date) {
  const n = daysFrom(iso, now);
  if (n === 0) return "Šodien";
  if (n === 1) return "Rīt";
  if (n === -1) return "Vakar";
  return n > 1 && n < 7 ? cap(weekdayWhen(parseDate(iso))) : fullDate(iso);
}

export interface DueTask {
  task: HomeTask;
  /** The lesson the task is due for, when it's in the loaded weeks. */
  lesson?: Lesson;
  /** YYYY-MM-DD of the due day. */
  date: string;
}

/** Entries that only say there is no homework: the whole text, nothing attached. */
const NO_HOMEWORK = /^(nav uzdots|nav uzdevuma|nav mājasdarba|nav mājas darba|mājasdarbs nav uzdots|mājas darbs nav uzdots|bez mājasdarba)[.!]*$/i;
const isNothing = (h: HomeTask) => !h.task?.attachments?.length && NO_HOMEWORK.test(stripHtml(h.task?.text ?? "").replace(/\s+/g, " ").trim());

/**
 * Homework keyed by the lesson it's due for (`YYYY-MM-DD|n`). Tasks appear on the lesson where they were
 * given; `lessonDate` / `lessonNumberInDiary` point to where they're due.
 */
export function homeworkByDue(days: DiaryDay[]): Map<string, DueTask[]> {
  const out = new Map<string, DueTask[]>();
  const seen = new Set<number>();
  for (const d of days)
    for (const l of lessonsOf(d))
      for (const h of l.homeTasks ?? []) {
        if (seen.has(h.id) || isNothing(h)) continue;
        seen.add(h.id);
        const due = parseDate(h.lessonDate);
        const dueDay = days.find((x) => sameDay(parseDate(x.date), due));
        const lesson = dueDay ? lessonsOf(dueDay).find((x) => x.lessonNumber === h.lessonNumberInDiary) : undefined;
        const key = dueKey(due, h.lessonNumberInDiary);
        const list = out.get(key) ?? [];
        list.push({ task: h, lesson: lesson ?? (sameDay(parseDate(d.date), due) ? l : undefined), date: isoDate(due) });
        out.set(key, list);
      }
  return out;
}

export const dueKey = (d: Date | string, n: number | undefined) => `${isoDate(typeof d === "string" ? parseDate(d) : d)}|${n ?? "x"}`;

/** Homework due for this lesson plus homework given in it, without duplicates. */
export function homeworkFor(l: Lesson, date: string, due: Map<string, DueTask[]> | undefined): HomeTask[] {
  const list = [...(due?.get(dueKey(date, l.lessonNumber)) ?? []).map((x) => x.task)];
  for (const h of l.homeTasks ?? []) if (!list.some((x) => x.id === h.id)) list.push(h);
  return list;
}

/** Subject-tinted surface for lesson blocks (needs `--subj`, see subjectStyle). */
const TINT = "bg-[color-mix(in_srgb,var(--subj)_16%,var(--sheet))] hover:bg-[color-mix(in_srgb,var(--subj)_26%,var(--sheet))]";
const TINT_PAST = "bg-[color-mix(in_srgb,var(--subj)_10%,var(--sheet))] hover:bg-[color-mix(in_srgb,var(--subj)_18%,var(--sheet))]";
const TINT_NOW = "bg-[color-mix(in_srgb,var(--subj)_32%,var(--sheet))] ring-2 ring-foreground";

export const tintOf = (state: LessonState | null) => (state === "current" ? TINT_NOW : state === "past" ? TINT_PAST : TINT);

/** The current time, refreshed every `ms` so "beidzas pēc 12 min" stays right. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/**
 * Consecutive lessons of the same subject in the same room (double periods), so compact lists show
 * "1.–2. Fizika" once instead of twice.
 */
export function runsOf(lessons: Lesson[]): Lesson[][] {
  const out: Lesson[][] = [];
  for (const l of lessons) {
    const run = out[out.length - 1];
    const prev = run?.[run.length - 1];
    if (
      prev &&
      prev.lessonNumber != null &&
      l.lessonNumber === prev.lessonNumber + 1 &&
      prev.classJournalName === l.classJournalName &&
      (prev.roomNumber ?? "").trim() === (l.roomNumber ?? "").trim()
    )
      run.push(l);
    else out.push([l]);
  }
  return out;
}

/** Every lesson on its own, even when the same subject runs twice in a row (the diary and Today show each period). */
export const singles = (lessons: Lesson[]): Lesson[][] => lessons.map((l) => [l]);

/** Runs with the lesson numbers missing before and between them (free periods, from the 1st) put in as bare numbers, so they show as blank slots. */
export function withGaps(runs: Lesson[][]): (Lesson[] | number)[] {
  const out: (Lesson[] | number)[] = [];
  let last: number | undefined = 0;
  for (const run of runs) {
    const n = run[0].lessonNumber;
    if (n != null && last != null) for (let k = last + 1; k < n; k++) out.push(k);
    out.push(run);
    last = run[run.length - 1].lessonNumber ?? last;
  }
  return out;
}

const uniq = <T,>(xs: T[], key: (x: T) => unknown) => xs.filter((x, i) => xs.findIndex((y) => key(y) === key(x)) === i);

/** One lesson standing for a run: topics, homework, grades and tests of all its lessons together. */
export function mergeRun(run: Lesson[]): Lesson {
  if (run.length === 1) return run[0];
  const all = <K extends "lessonSubjects" | "homeTasks" | "evaluations" | "scheduledTests" | "thirdPartyEvents">(k: K) =>
    run.flatMap((l) => (l[k] ?? []) as NonNullable<Lesson[K]>[number][]);
  return {
    ...run[0],
    lessonSubjects: uniq(all("lessonSubjects"), (x) => x.value?.text),
    homeTasks: uniq(all("homeTasks"), (x) => x.id),
    evaluations: uniq(all("evaluations"), (x) => x.id),
    scheduledTests: uniq(all("scheduledTests"), (x) => x.description?.text),
    thirdPartyEvents: all("thirdPartyEvents"),
    isOnlyForCurrentWeek: run.some((l) => l.isOnlyForCurrentWeek),
  };
}

/** "3." or "3.–4." */
export const runNumbers = (run: Lesson[]) => {
  const a = run[0].lessonNumber;
  const b = run[run.length - 1].lessonNumber;
  if (a == null) return "–";
  return b != null && b !== a ? `${a}.–${b}.` : `${a}.`;
};

/** State of a run: current if any lesson is on, past when all are over. */
export function runState(b: BellSchedule, run: Lesson[], now: Date): LessonState | null {
  const st = run.map((l) => lessonState(b, l.lessonNumber, now));
  if (st.includes("current")) return "current";
  if (st.every((x) => x === "past")) return "past";
  if (st.includes(null)) return null;
  return st.includes("past") ? "current" : "upcoming"; // in the break inside a double period
}

/** Homework for every lesson of a run, without duplicates. */
export const homeworkForRun = (run: Lesson[], date: string, due: Map<string, DueTask[]> | undefined) =>
  uniq(run.flatMap((l) => homeworkFor(l, date, due)), (h) => h.id);

/** Everything the lesson modal needs for a run of lessons. */
export function openRun(run: Lesson[], date: string, schedule: TestScheduleDay[] | undefined, due: Map<string, DueTask[]> | undefined): OpenLesson {
  return {
    lesson: mergeRun(run),
    date,
    test: run.some((l) => isTestLesson(l, scheduledTestFor(schedule, date, l))),
    scheduled: run.map((l) => scheduledTestFor(schedule, date, l)).find(Boolean),
    homework: homeworkForRun(run, date, due),
    to: run[run.length - 1].lessonNumber,
  };
}
