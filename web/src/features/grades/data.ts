// Queries and pure helpers for the Grades feature.
import { queryOptions, useQueries, useQuery, type QueryClient } from "@tanstack/react-query";
import { ApiError, ek, ekOr, isPremiumError } from "../../lib/api";
import { addDays, isoDate, num } from "../../lib/format";
import { evaluationQuery, periodsQuery, queryClient, useUser, userQuery } from "../../lib/queries";
import type { DiaryDay, Lesson } from "../diary/types";
import type { User } from "../../lib/types";
import { useViewParam } from "./params";
import { chartFrom, classStatsQuery, journalKey, ratingsFrom, type JournalStats, type Mine } from "./shared";
import { averages, mean, placeOf, scaleOf, type Scored } from "./stats";
import type {
  Evaluation,
  EvaluationDetail,
  EvaluationsSummary,
  Journal,
  JournalItem,
  JournalReport,
  RatingsEntry,
  StudyPeriod,
  TestReport,
} from "./types";

// ---------------------------------------------------------------- periods

export interface PeriodOption {
  key: string;
  label: string;
  from: string; // YYYY-MM-DD
  to: string;
}

const day = (s: string) => s.slice(0, 10);

/** Semesters and the whole year from /study-year-periods (months are ignored, like the official app). */
function periodOptions(data: StudyPeriod[] | null | undefined, user: User | undefined, settled: boolean): PeriodOption[] {
  const options: PeriodOption[] = [];
  let sem = 0;
  for (const p of data ?? []) {
    if (p.typeCode === "ptid_Semester") {
      sem++;
      options.push({ key: `s${sem}`, label: `${sem}. semestris`, from: day(p.datePeriod.from), to: day(p.datePeriod.to) });
    }
  }
  const year = data?.find((p) => p.typeCode === "ptid_Year");
  if (year) options.push({ key: "gads", label: "Gads", from: day(year.datePeriod.from), to: day(year.datePeriod.to) });
  if (!options.length && user && settled) {
    const y = user.studyYear.datePeriod;
    return [{ key: "gads", label: "Gads", from: day(y.from), to: day(y.to) }];
  }
  return options;
}

/** The semester containing today, else the year. */
function defaultOption(options: PeriodOption[]): PeriodOption | undefined {
  const today = isoDate(new Date());
  return (
    options.find((o) => o.key.startsWith("s") && o.from <= today && today <= o.to) ?? options.find((o) => o.key === "gads") ?? options[0]
  );
}

export function usePeriods() {
  const user = useUser();
  const q = useQuery(periodsQuery);
  const options = periodOptions(q.data, user.data, !q.isPending);
  return { options, isPending: q.isPending, isError: q.isError && !options.length, error: q.error, refetch: q.refetch };
}

/** The selected period, kept in `?p=`. Defaults to the semester containing today, else the year. */
export function useSelectedPeriod() {
  const periods = usePeriods();
  const [key, select] = useViewParam("p");
  const selected = periods.options.find((o) => o.key === key) ?? defaultOption(periods.options);
  return { ...periods, selected, select };
}

// ---------------------------------------------------------------- queries

const journalsQuery = queryOptions({ queryKey: ["journals"], queryFn: () => ek<Journal[] | null>("/journals"), staleTime: 30 * 60_000 });

export const useJournals = () => useQuery(journalsQuery);

const reportQuery = (j: Journal | undefined, p: PeriodOption | undefined) =>
  queryOptions({
    queryKey: ["journal-report", j?.journalId, p?.from, p?.to],
    queryFn: () =>
      ekOr<JournalReport>("/journal-reports", { from: p!.from, to: p!.to, ...j!.journalId }, async () => {
        const [days, shared] = await Promise.all([queryClient.fetchQuery(diaryRangeQuery(p!.from, p!.to)), sharedStats(p!)]);
        return withShared(reportFromDiary(days, j!), shared?.journals[journalKey(j!.journalId)]);
      }),
  });

/** Classmates' shared statistics for the period, or null when there are none (or the app can't store them). */
const sharedStats = (p: PeriodOption) => queryClient.fetchQuery(classStatsQuery(p.from, p.to)).catch(() => null);

/** Add the class charts classmates shared to a report built from the diary, with this student placed in them. */
function withShared(report: JournalReport, shared: { data: JournalStats; updatedAt: number } | undefined): JournalReport {
  if (!shared) return report;
  const avg = averages(gradesOf(report));
  const d = shared.data;
  return {
    ...report,
    charts: {
      decimalChartData: chartFrom(d.numeric, avg.numeric, "numeric"),
      percentChartData: chartFrom(d.percent, avg.percent, "percent"),
      weightedChartData: chartFrom(d.weighted, null, "numeric"),
    },
    sharedAt: shared.updatedAt,
  };
}

/** /evaluation-ratings for an account without the subscription: the shared lists, with this student's diary averages. */
async function ratingsFromShared(p: PeriodOption): Promise<RatingsEntry[] | null> {
  const [shared, days, journals] = await Promise.all([sharedStats(p), queryClient.fetchQuery(diaryRangeQuery(p.from, p.to)), queryClient.fetchQuery(journalsQuery)]);
  if (!shared?.ratings) return null;
  const mine: Mine = { numeric: { total: null, byDiscipline: new Map() }, percent: { total: null, byDiscipline: new Map() } };
  for (const j of journals ?? []) {
    const avg = averages(gradesOf(reportFromDiary(days, j)));
    for (const s of ["numeric", "percent"] as const) {
      const v = avg[s];
      if (v != null && !mine[s].byDiscipline.has(j.journalId.disciplineId)) mine[s].byDiscipline.set(j.journalId.disciplineId, { name: j.name, value: v });
    }
  }
  // E-klase's total: the mean of the subject averages on that scale.
  for (const s of ["numeric", "percent"] as const) mine[s].total = mean([...mine[s].byDiscipline.values()].map((x) => x.value));
  const out = ratingsFrom(shared.ratings.data, mine);
  return out.length ? out : null;
}

// ---------------------------------------------------------------- without the subscription

// Journal reports, the grade summary and the ratings need E-klase's paid "Ģimenes komplekts". The diary doesn't, and
// it carries every grade with its lesson, so for free accounts the grades pages are built from it instead. What it
// can't give is the class comparison (each grade's own class chart still comes from /evaluations/{id}).

/** The diary from `from` to `to`, but not past today: later days have no grades yet. One request, shared by every subject. */
const diaryRangeQuery = (from: string, to: string) => {
  const today = isoDate(new Date());
  const end = to < today ? to : today;
  return queryOptions({
    queryKey: ["diary-range", from, end],
    queryFn: async () => (end < from ? [] : ((await ek<DiaryDay[] | null>("/diary", { from, to: end })) ?? [])),
    staleTime: 5 * 60_000,
  });
};

const LESSON = { name: "Mācību stunda", lessonTypeId: "ltid_Lesson" };

/** Diary grades may lack a lesson type; the grades pages expect one. */
const gradesIn = (l: Lesson): Evaluation[] =>
  (l.evaluations ?? []).map((e) => ({ ...e, lesson: { ...e.lesson, type: e.lesson.type ?? LESSON, subject: e.lesson.subject ?? null } }));

/** A journal report as far as the diary can tell: the lessons of that subject with their grades, no class charts. */
export function reportFromDiary(days: DiaryDay[], j: Journal): JournalReport {
  const items: JournalItem[] = [];
  for (const d of days) {
    for (const l of d.lessons ?? []) {
      if (l.classJournalName !== j.name) continue;
      const subject = l.lessonSubjects?.[0];
      const lesson = (e?: Evaluation | null): JournalItem => {
        const type = e?.lesson.type;
        const isTest = !!(e?.lesson.isTest || subject?.isTest);
        return {
          date: d.date,
          lessonNumber: l.lessonNumber ?? 0,
          entryType: "realLesson",
          lessonTypeGlobalIdentity: type?.lessonTypeId ?? "ltid_Lesson",
          isTest,
          isDraft: !!subject?.isDraft,
          isWeightedEvaluation: !!e?.isWeighted,
          record: {
            lesson: {
              subjectWithAttachments: subject?.value ?? null,
              homeTasks: l.homeTasks,
              lessonType: type?.name ?? LESSON.name,
              lessonTypeCode: type?.lessonTypeId ?? LESSON.lessonTypeId,
              evaluation: e ?? null,
            },
          },
        };
      };
      const evals = gradesIn(l);
      if (evals.length) items.push(...evals.map(lesson));
      else items.push(lesson());
    }
  }
  return {
    teacherName: (j.journalTeachers ?? []).map((t) => `${t.lastName} ${t.firstName}`).join(", "),
    journalItems: items,
    charts: null,
    allEvaluationsCharts: null,
    thirdPartyEvents: null,
    nonAttendancesByType: null,
    fromDiary: true,
  };
}

/** How far back the free-account summary looks for the latest grades. */
const SUMMARY_DAYS = 35;

/** /evaluations/summary from the diary: the grades of the last few weeks, newest first, with their subject. */
async function summaryFromDiary(): Promise<EvaluationsSummary> {
  const now = new Date();
  const days = await queryClient.fetchQuery(diaryRangeQuery(isoDate(addDays(now, -SUMMARY_DAYS)), isoDate(now)));
  const evaluations = days
    .flatMap((d) => (d.lessons ?? []).flatMap((l) => gradesIn(l).map((e) => ({ ...e, disciplineName: l.classJournalName }))))
    .sort((a, b) => b.timeCreated.localeCompare(a.timeCreated) || b.id - a.id);
  return { evaluations, nonAttendances: [], fromDiary: true };
}

export const useJournalReport = (j: Journal | undefined, p: PeriodOption | undefined) =>
  useQuery({ ...reportQuery(j, p), enabled: !!j && !!p });

export const useJournalReports = (journals: Journal[], p: PeriodOption | undefined) =>
  useQueries({ queries: journals.map((j) => ({ ...reportQuery(j, p), enabled: !!p })) });

/** GET /evaluations/summary: the latest grades (Today, profile colours). */
export const summaryQuery = queryOptions({
  queryKey: ["evaluations-summary"],
  queryFn: () => ekOr<EvaluationsSummary>("/evaluations/summary", undefined, summaryFromDiary),
});

export const useSummary = () => useQuery(summaryQuery);

/** Premium. Without the subscription: rebuilt from classmates' shared lists, else null so callers can simply hide it. */
const ratingsQuery = (p: PeriodOption | undefined) =>
  queryOptions({
    queryKey: ["evaluation-ratings", p?.from, p?.to],
    enabled: !!p,
    queryFn: async () => {
      try {
        const params = { "datePeriodModel.from": p!.from, "datePeriodModel.to": p!.to, includeSameLevelClasses: false };
        return (await ekOr<RatingsEntry[] | null>("/evaluation-ratings", params, () => ratingsFromShared(p!))) ?? [];
      } catch (e) {
        if (e instanceof ApiError && e.status === 403) return null;
        throw e;
      }
    },
  });

export const useRatings = (p: PeriodOption | undefined) => useQuery(ratingsQuery(p));

export const useEvaluation = (id: number | null) => useQuery(evaluationQuery<EvaluationDetail>(id));

/** Premium too; resolves to null on 403 so the sheet just leaves it out. */
const testReportQuery = (testId: number | null | undefined) =>
  queryOptions({
    queryKey: ["test-report", testId],
    enabled: testId != null,
    queryFn: async () => {
      try {
        return await ek<TestReport>(`/test-reports/${testId}`);
      } catch (e) {
        if (e instanceof ApiError && (e.status === 403 || e.status === 404)) return null;
        throw e;
      }
    },
  });

export const useTestReport = (testId: number | null | undefined) => useQuery(testReportQuery(testId));

// ---------------------------------------------------------------- prefetch

/** Warm the grades overview: every subject's report and the ratings for the default period. */
export async function prefetchGrades(qc: QueryClient) {
  const [periods, user, journals] = await Promise.all([
    qc.ensureQueryData(periodsQuery).catch(() => null),
    qc.ensureQueryData(userQuery),
    qc.ensureQueryData(journalsQuery),
  ]);
  const p = defaultOption(periodOptions(periods, user, true));
  if (!p) return;
  await Promise.all([qc.prefetchQuery(ratingsQuery(p)), ...(journals ?? []).map((j) => qc.prefetchQuery(reportQuery(j, p)))]);
}

/** Warm one grade's sheet: its details, then the test report if it was a test. */
export async function prefetchGrade(qc: QueryClient, id: number) {
  const d = await qc.ensureQueryData(evaluationQuery<EvaluationDetail>(id));
  if (d?.lesson.testId) await qc.prefetchQuery(testReportQuery(d.lesson.testId));
}

// ---------------------------------------------------------------- grade model

export type Scale = "numeric" | "percent" | "other";

export interface GradeEntry {
  id: number;
  value: string;
  scale: Scale;
  n: number | null;
  date: string;
  /** When the teacher entered it. */
  created: string;
  isTest: boolean;
  isWeighted: boolean;
  lessonType: string;
  topic: string | null;
}

/** Every grade in a journal report, oldest first. */
export function gradesOf(r: JournalReport | undefined): GradeEntry[] {
  const out: GradeEntry[] = [];
  for (const it of r?.journalItems ?? []) {
    const rec = it.record?.lesson ?? it.record?.specialLesson;
    const e = rec?.evaluation;
    if (!rec || !e) continue;
    out.push(toEntry(e, rec.lessonType, rec.subjectWithAttachments?.text ?? e.lesson.subject, it.isTest));
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

export function toEntry(e: Evaluation, lessonType?: string, topic?: string | null, isTest?: boolean): GradeEntry {
  const scale = scaleOf(e.value);
  return {
    id: e.id,
    value: e.value.trim(),
    scale,
    n: scale === "other" ? null : num(e.value),
    date: e.lesson.date,
    created: e.timeCreated,
    isWeighted: e.isWeighted,
    isTest: isTest ?? e.lesson.isTest,
    lessonType: lessonType ?? e.lesson.type.name,
    topic: topic ?? e.lesson.subject,
  };
}

// ---------------------------------------------------------------- class comparison

export interface Comparison {
  student: number;
  klass: number;
  /** 1-based place among classmates' averages (ties share the better place), if known. */
  place?: number;
  classSize?: number;
  /** Every classmate's average, best first, and which one is yours. */
  values?: number[];
  mine?: number;
}

export interface SubjectComparison {
  numeric?: Comparison;
  percent?: Comparison;
  weighted?: Comparison;
}

const RATING_KEY: Record<string, keyof SubjectComparison> = { Numeric: "numeric", Percent: "percent", Weighted: "weighted" };

function withClass(c: Comparison, chart: { evaluation: { value: number }; isCurrentStudent: boolean }[] | null | undefined) {
  const sorted = [...(chart ?? [])].sort((a, b) => b.evaluation.value - a.evaluation.value);
  const mine = sorted.findIndex((v) => v.isCurrentStudent);
  if (mine < 0) return;
  c.values = sorted.map((v) => v.evaluation.value);
  c.mine = mine;
  c.place = placeOf(c.values, c.values[mine]);
  c.classSize = sorted.length;
}

/** Per-discipline student/class averages from /evaluation-ratings, split by scale. */
export function ratingsByDiscipline(ratings: RatingsEntry[] | null | undefined) {
  const map = new Map<number, SubjectComparison>();
  for (const entry of ratings ?? []) {
    const key = RATING_KEY[entry.type];
    if (!key) continue;
    for (const v of entry.charts.averageEvaluationsByDisciplineChart?.chartValues ?? []) {
      const c: Comparison = { student: v.averageStudentEvaluation.value, klass: v.averageClassEvaluation.value };
      withClass(c, entry.charts.studentAverageEvaluationsCharts?.chartsByDiscipline?.find((d) => d.disciplineId === v.disciplineId)?.chartValues);
      map.set(v.disciplineId, { ...map.get(v.disciplineId), [key]: c });
    }
  }
  return map;
}

/** Your and the class's total on one scale (E-klase's own figures). */
export function ratingTotals(ratings: RatingsEntry[] | null | undefined, scale: keyof SubjectComparison = "numeric"): Comparison | null {
  const charts = ratings?.find((r) => RATING_KEY[r.type] === scale)?.charts;
  const n = charts?.averageEvaluationsByDisciplineChart;
  if (!n?.averageStudentEvaluationTotal || !n.averageClassEvaluationTotal) return null;
  const c: Comparison = { student: n.averageStudentEvaluationTotal.value, klass: n.averageClassEvaluationTotal.value };
  withClass(c, charts?.studentAverageEvaluationsCharts?.summaryChartForAllDisciplines?.chartValues);
  return c;
}

/** The class side of a journal report's own chart: what we have when /evaluation-ratings isn't available. */
export function reportComparison(report: JournalReport | undefined, scale: Scored): Comparison | undefined {
  const c = scale === "percent" ? report?.charts?.percentChartData : report?.charts?.decimalChartData;
  if (!c?.studentEvaluation || !c.averageClassEvaluation) return undefined;
  const values = c.chartItems ?? [];
  return {
    student: c.studentEvaluation.value,
    klass: c.averageClassEvaluation.value,
    ...(values.length && c.studentPlace > 0 ? { place: c.studentPlace, classSize: values.length, values, mine: c.indexOfStudentEvaluation } : {}),
  };
}

/** Ratings first (they match E-klase's totals), the journal's chart otherwise. */
export const compareOn = (scale: Scored, cmp: SubjectComparison | undefined, report: JournalReport | undefined) => cmp?.[scale] ?? reportComparison(report, scale);

/** URL id for a subject: the disciplineId (unique per student in practice). */
export const subjectSlug = (j: Journal) => String(j.journalId.disciplineId);
