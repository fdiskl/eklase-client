// Queries and pure helpers for the Grades feature.
import { queryOptions, useQueries, useQuery, type QueryClient } from "@tanstack/react-query";
import { ApiError, ek } from "../../lib/api";
import { isoDate, num } from "../../lib/format";
import { evaluationQuery, periodsQuery, useUser, userQuery } from "../../lib/queries";
import type { User } from "../../lib/types";
import { useViewParam } from "./params";
import { placeOf, scaleOf, type Scored } from "./stats";
import type {
  Evaluation,
  EvaluationDetail,
  EvaluationsSummary,
  Journal,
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
    queryFn: () => ek<JournalReport>("/journal-reports", { from: p!.from, to: p!.to, ...j!.journalId }),
  });

export const useJournalReport = (j: Journal | undefined, p: PeriodOption | undefined) =>
  useQuery({ ...reportQuery(j, p), enabled: !!j && !!p });

export const useJournalReports = (journals: Journal[], p: PeriodOption | undefined) =>
  useQueries({ queries: journals.map((j) => ({ ...reportQuery(j, p), enabled: !!p })) });

/** GET /evaluations/summary: the latest grades (Today, profile colours). */
export const summaryQuery = queryOptions({ queryKey: ["evaluations-summary"], queryFn: () => ek<EvaluationsSummary>("/evaluations/summary") });

export const useSummary = () => useQuery(summaryQuery);

/** Premium. Resolves to null when the account has no subscription (403), so callers can simply hide it. */
const ratingsQuery = (p: PeriodOption | undefined) =>
  queryOptions({
    queryKey: ["evaluation-ratings", p?.from, p?.to],
    enabled: !!p,
    queryFn: async () => {
      try {
        return (await ek<RatingsEntry[] | null>("/evaluation-ratings", {
          "datePeriodModel.from": p!.from,
          "datePeriodModel.to": p!.to,
          includeSameLevelClasses: false,
        })) ?? [];
      } catch (e) {
        if (e instanceof ApiError && (e.status === 403 || e.type === "PremiumSubscriptionRequired")) return null;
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
export function ratingTotals(ratings: RatingsEntry[] | null | undefined, scale: Scored = "numeric"): Comparison | null {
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
