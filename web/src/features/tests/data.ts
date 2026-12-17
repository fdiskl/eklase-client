import { useQuery, type QueryClient } from "@tanstack/react-query";
import { ApiError, ek } from "../../lib/api";
import { evaluationQuery, periodsQuery } from "../../lib/queries";
import { testScheduleQuery } from "../diary/data";
import { addDays, dayMonthShort, isoDate, parseDate, plural, startOfDay, startOfWeek } from "../../lib/format";
import type { DiaryDay, EvaluationDetail, PastTest, ScheduleDay, StudyPeriod, TestReport, UpcomingTest } from "./types";

// Query keys are prefixed with the feature name so they never collide with another feature's transformed data.

// The schedule, the periods and a grade's details are raw shared entries; only `select` differs per feature.
export const useSchedule = () => useQuery({ ...testScheduleQuery, select: (d) => flattenSchedule(d as ScheduleDay[] | null) });

export const usePeriods = () => useQuery(periodsQuery);

export const prefetchTests = (qc: QueryClient) => qc.prefetchQuery(testScheduleQuery);

export function usePastTests(range: { from: Date; to: Date } | null) {
  return useQuery({
    queryKey: ["tests", "diary", range && isoDate(range.from), range && isoDate(range.to)],
    queryFn: () => ek<DiaryDay[] | null>("/diary", { from: isoDate(range!.from), to: isoDate(range!.to) }),
    select: pastTestsFromDiary,
    enabled: !!range,
  });
}

export const useEvaluation = (id: number | undefined) => useQuery(evaluationQuery<EvaluationDetail>(id || null));

/** The test's report, or null where E-klase doesn't give it (no Ģimenes komplekts, or no report): the sheet leaves it out. */
export const useTestReport = (testId: number | null | undefined) =>
  useQuery({
    queryKey: ["tests", "report", testId],
    queryFn: () =>
      ek<TestReport>(`/test-reports/${testId}`).catch((e) => {
        if (e instanceof ApiError && (e.status === 403 || e.status === 404)) return null;
        throw e;
      }),
    enabled: !!testId,
    retry: false,
  });

// ---- Transforms ----

function flattenSchedule(days: ScheduleDay[] | null): UpcomingTest[] {
  return (days ?? []).flatMap((d) =>
    (d.scheduledTests ?? []).map((t, i) => ({
      key: `${d.date}-${t.discipline.name}-${t.lessonNumberInDiary ?? i}`,
      date: d.date,
      subject: t.discipline.name,
      teachers: t.discipline.teacherNames ?? [],
      description: t.description,
      lessonNumber: t.lessonNumberInDiary,
      lastModification: t.lastModification,
    })),
  );
}

/** Lessons in the diary that were tests: graded as a test, or marked as a test in the lesson topic. Newest first. */
function pastTestsFromDiary(days: DiaryDay[] | null): PastTest[] {
  const today = startOfDay(new Date());
  const out: PastTest[] = [];
  for (const day of days ?? []) {
    for (const l of day.lessons ?? []) {
      const grade = (l.evaluations ?? []).find((e) => !e.isNonAttendance && (e.lesson.isTest || e.lesson.type.lessonTypeId === "ltid_Test"));
      const topicTest = (l.lessonSubjects ?? []).find((s) => s.isTest);
      if (!grade && !topicTest) continue;
      if (!grade && parseDate(day.date) >= today) continue;
      const isProperTest = grade ? grade.lesson.type.lessonTypeId === "ltid_Test" : true;
      out.push({
        key: `${day.date}-${l.lessonNumber ?? ""}-${l.classJournalName}`,
        date: day.date,
        subject: l.classJournalName,
        lessonNumber: l.lessonNumber,
        topic: topicTest?.value ?? l.lessonSubjects?.[0]?.value ?? (grade?.lesson.subject ? { text: grade.lesson.subject } : null),
        typeName: isProperTest ? (grade?.lesson.type.name ?? "Pārbaudes darbs") : "Vērtēts darbs stundā",
        grade,
      });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || (b.lessonNumber ?? 0) - (a.lessonNumber ?? 0));
}

// ---- Dates ----

/** Whole days from today to `date` (negative in the past). */
export function daysFromToday(date: string, now = new Date()) {
  return Math.round((startOfDay(parseDate(date)).getTime() - startOfDay(now).getTime()) / 86_400_000);
}

/** "šodien" / "rīt" / "parīt" / "pēc 6 dienām". */
export function untilLabel(date: string) {
  const n = daysFromToday(date);
  if (n <= 0) return "šodien";
  if (n === 1) return "rīt";
  if (n === 2) return "parīt";
  return `pēc ${plural(n, "dienas", "dienām")}`;
}

/** Compact countdown for chips: "šodien" / "rīt" / "pēc 3 d.". */
export function countdown(date: string) {
  const n = daysFromToday(date);
  if (n <= 0) return "šodien";
  if (n === 1) return "rīt";
  return `pēc ${n} d.`;
}

/** Tests within this many days get the highlighter. */
export const SOON_DAYS = 2;

/** Group by Monday-based week, labelled "Šonedēļ", "Nākamnedēļ" or "14.–18. dec.". */
export function groupByWeek<T extends { date: string }>(items: T[]) {
  const thisWeek = startOfWeek(new Date()).getTime();
  const groups = new Map<number, T[]>();
  for (const it of items) {
    const w = startOfWeek(parseDate(it.date)).getTime();
    groups.set(w, [...(groups.get(w) ?? []), it]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([w, list]) => {
      const start = new Date(w);
      const weeks = Math.round((w - thisWeek) / (7 * 86_400_000));
      const label = weeks === 0 ? "Šonedēļ" : weeks === 1 ? "Nākamnedēļ" : weekRange(start);
      return { key: w, label, items: list };
    });
}

/** Group already sorted items by calendar day. */
export function byDay<T extends { date: string }>(items: T[]) {
  const days = new Map<string, T[]>();
  for (const it of items) {
    const k = it.date.slice(0, 10);
    days.set(k, [...(days.get(k) ?? []), it]);
  }
  return [...days.entries()].map(([date, list]) => ({ date: `${date}T00:00:00`, items: list }));
}

/** Monday–Friday of the week: "14.–18. dec." or "28. dec. – 1. janv.". */
function weekRange(monday: Date) {
  const fri = addDays(monday, 4);
  return monday.getMonth() === fri.getMonth() ? `${monday.getDate()}.–${dayMonthShort(fri)}` : `${dayMonthShort(monday)} – ${dayMonthShort(fri)}`;
}

/** The term (semester) containing today, or the last one that has started (for archived years). */
export function currentTerm(periods: StudyPeriod[] | null | undefined): StudyPeriod | undefined {
  const terms = (periods ?? []).filter((p) => p.typeCode === "ptid_Semester");
  const now = new Date();
  return (
    terms.find((p) => parseDate(p.datePeriod.from) <= now && now <= parseDate(p.datePeriod.to)) ??
    [...terms].reverse().find((p) => parseDate(p.datePeriod.from) <= now) ??
    (periods ?? []).find((p) => p.typeCode === "ptid_Year")
  );
}
