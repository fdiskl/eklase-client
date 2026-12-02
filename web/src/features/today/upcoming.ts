// What's coming: tests, homework lessons, timetable changes, notes and the week's workload.
import { addDays, isoDate, parseDate, sameDay, startOfDay } from "../../lib/format";
import { isTestLesson, lessonsOf, plainText, sameSubject, scheduledTestFor, topicText } from "../diary/data";
import { openRun, orderedLessons, runsOf, type DueTask } from "../diary/plan";
import type { DiaryDay, Lesson, OpenLesson, TestScheduleDay } from "../diary/types";

/** A lesson stand-in for something beyond the loaded diary weeks. */
const standIn = (subject: string, lessonNumber: number | undefined): Lesson => ({
  lessonNumber,
  classJournalName: subject,
  isOnlyForCurrentWeek: false,
  lessonSubjects: [],
  homeTasks: [],
  evaluations: [],
  scheduledTests: [],
  thirdPartyEvents: [],
  videoMeetings: [],
});

/** The lesson a task is due for, showing just that task. */
export function openFor({ task, lesson, date }: DueTask): OpenLesson {
  return { lesson: lesson ?? standIn(task.journalName, task.lessonNumberInDiary), date, test: lesson ? isTestLesson(lesson) : false, homework: [task] };
}

export interface UpcomingTest {
  date: string;
  subject: string;
  topic: string;
  lessonNumber?: number;
  open: OpenLesson;
}

/** Tests in [from, to): the published schedule plus test lessons already in the diary. */
export function upcomingTests(days: DiaryDay[], schedule: TestScheduleDay[], due: Map<string, DueTask[]>, from: Date, to: Date): UpcomingTest[] {
  const inRange = (iso: string) => {
    const d = parseDate(iso);
    return d >= from && d < to;
  };
  const out: UpcomingTest[] = [];
  for (const sd of schedule) {
    if (!inRange(sd.date)) continue;
    const day = days.find((d) => sameDay(parseDate(d.date), parseDate(sd.date)));
    for (const t of sd.scheduledTests ?? []) {
      const run = day && runsOf(orderedLessons(day)).find((r) => r.some((l) => l.lessonNumber === t.lessonNumberInDiary) && sameSubject(t.discipline.name, r[0].classJournalName));
      out.push({
        date: sd.date,
        subject: t.discipline.name,
        topic: plainText(t.description.text),
        lessonNumber: t.lessonNumberInDiary,
        open: run
          ? { ...openRun(run, sd.date, schedule, due), test: true, scheduled: t }
          : { lesson: standIn(t.discipline.name, t.lessonNumberInDiary), date: sd.date, test: true, scheduled: t, homework: [] },
      });
    }
  }
  for (const d of days) {
    if (!inRange(d.date)) continue;
    for (const run of runsOf(orderedLessons(d))) {
      const test = run.find((l) => isTestLesson(l));
      if (!test || out.some((t) => sameDay(parseDate(t.date), parseDate(d.date)) && sameSubject(t.subject, test.classJournalName))) continue;
      out.push({
        date: d.date,
        subject: test.classJournalName,
        topic: plainText(test.scheduledTests?.[0]?.description?.text) || topicText(test),
        lessonNumber: test.lessonNumber,
        open: openRun(run, d.date, schedule, due),
      });
    }
  }
  return out.sort((a, b) => parseDate(a.date).getTime() - parseDate(b.date).getTime() || (a.lessonNumber ?? 0) - (b.lessonNumber ?? 0));
}

/** Runs from `from` on that differ from the usual timetable (this week and next). */
export const changesIn = (days: DiaryDay[], from: Date) =>
  days
    .filter((d) => parseDate(d.date) >= from)
    .flatMap((d) =>
      runsOf(orderedLessons(d))
        .filter((r) => r.some((l) => l.isOnlyForCurrentWeek))
        .map((run) => ({ day: d, run })),
    );

/** Days from the last week (or ahead) with a teacher's note or a behaviour entry, newest first. */
export const noteDays = (days: DiaryDay[], now: Date) =>
  days
    .filter((d) => (d.diaryNotes?.length || d.behaviourEntries?.length) && parseDate(d.date) >= addDays(startOfDay(now), -6))
    .sort((a, b) => b.date.localeCompare(a.date));

export interface DayLoad {
  day: DiaryDay;
  lessons: number;
  tests: number;
  homework: number;
}

/** Lessons, tests and homework of each school day in `days`. */
export function workload(days: DiaryDay[], schedule: TestScheduleDay[] | undefined, due: Map<string, DueTask[]>): DayLoad[] {
  return days
    .map((day) => {
      const lessons = orderedLessons(day);
      return {
        day,
        lessons: lessons.length,
        // A test in a double period counts once.
        tests: runsOf(lessons).filter((r) => r.some((l) => isTestLesson(l, scheduledTestFor(schedule, day.date, l)))).length,
        homework: [...due.values()].flat().filter((x) => x.date === isoDate(parseDate(day.date))).length,
      };
    })
    .filter((x) => x.lessons > 0 || lessonsOf(x.day).length > 0);
}
