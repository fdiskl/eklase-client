// Queries and pure helpers for the Grades feature.
import { useQueries, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { ApiError, ek } from "../../lib/api";
import { isoDate, num } from "../../lib/format";
import { useUser } from "../../lib/queries";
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
export function usePeriods() {
  const user = useUser();
  const q = useQuery({ queryKey: ["study-year-periods"], queryFn: () => ek<StudyPeriod[] | null>("/study-year-periods"), staleTime: 60 * 60_000 });
  let options: PeriodOption[] = [];
  if (q.data) {
    let sem = 0;
    for (const p of q.data) {
      if (p.typeCode === "ptid_Semester") {
        sem++;
        options.push({ key: `s${sem}`, label: `${sem}. semestris`, from: day(p.datePeriod.from), to: day(p.datePeriod.to) });
      }
    }
    const year = q.data.find((p) => p.typeCode === "ptid_Year");
    if (year) options.push({ key: "gads", label: "Gads", from: day(year.datePeriod.from), to: day(year.datePeriod.to) });
  }
  if (!options.length && user.data && !q.isPending) {
    const y = user.data.studyYear.datePeriod;
    options = [{ key: "gads", label: "Gads", from: day(y.from), to: day(y.to) }];
  }
  return { options, isPending: q.isPending, isError: q.isError && !options.length, error: q.error, refetch: q.refetch };
}

/** The selected period, kept in `?p=`. Defaults to the semester containing today, else the year. */
export function useSelectedPeriod() {
  const periods = usePeriods();
  const [params, setParams] = useSearchParams();
  const key = params.get("p");
  const today = isoDate(new Date());
  const fallback =
    periods.options.find((o) => o.key.startsWith("s") && o.from <= today && today <= o.to) ??
    periods.options.find((o) => o.key === "gads") ??
    periods.options[0];
  const selected = periods.options.find((o) => o.key === key) ?? fallback;
  const select = (k: string) =>
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        n.set("p", k);
        return n;
      },
      { replace: true },
    );
  return { ...periods, selected, select };
}

// ---------------------------------------------------------------- queries

export const useJournals = () => useQuery({ queryKey: ["journals"], queryFn: () => ek<Journal[] | null>("/journals"), staleTime: 30 * 60_000 });

const reportQuery = (j: Journal | undefined, p: PeriodOption | undefined) => ({
  queryKey: ["journal-report", j?.journalId, p?.from, p?.to],
  queryFn: () => ek<JournalReport>("/journal-reports", { from: p!.from, to: p!.to, ...j!.journalId }),
});

export const useJournalReport = (j: Journal | undefined, p: PeriodOption | undefined) =>
  useQuery({ ...reportQuery(j, p), enabled: !!j && !!p });

export const useJournalReports = (journals: Journal[], p: PeriodOption | undefined) =>
  useQueries({ queries: journals.map((j) => ({ ...reportQuery(j, p), enabled: !!p })) });

export const useSummary = () => useQuery({ queryKey: ["evaluations-summary"], queryFn: () => ek<EvaluationsSummary>("/evaluations/summary") });

/** Premium. Resolves to null when the account has no subscription (403), so callers can simply hide it. */
export const useRatings = (p: PeriodOption | undefined) =>
  useQuery({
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

export const useEvaluation = (id: number | null) =>
  useQuery({ queryKey: ["evaluation", id], queryFn: () => ek<EvaluationDetail>(`/evaluations/${id}`), enabled: id != null });

/** Premium too; resolves to null on 403 so the sheet just leaves it out. */
export const useTestReport = (testId: number | null | undefined) =>
  useQuery({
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

// ---------------------------------------------------------------- grade model

export type Scale = "numeric" | "percent" | "other";

/** "8" and "7,5" are numeric (1–10); "57,5%" is percent; "AP", "ns", "i", "n", "ieskaitīts" are words. */
export function scaleOf(value: string): Scale {
  const v = value.trim();
  if (/^\d+([.,]\d+)?\s*%$/.test(v)) return "percent";
  if (/^\d+([.,]\d+)?$/.test(v)) return "numeric";
  return "other";
}

export interface GradeEntry {
  id: number;
  value: string;
  scale: Scale;
  n: number | null;
  date: string;
  isTest: boolean;
  lessonType: string;
  topic: string | null;
  attachments: number;
}

/** Every grade in a journal report, oldest first. */
export function gradesOf(r: JournalReport | undefined): GradeEntry[] {
  const out: GradeEntry[] = [];
  for (const it of r?.journalItems ?? []) {
    const rec = it.record?.lesson ?? it.record?.specialLesson;
    const e = rec?.evaluation;
    if (!rec || !e) continue;
    out.push(toEntry(e, rec.lessonType, rec.subjectWithAttachments?.text ?? e.lesson.subject, rec.subjectWithAttachments?.attachments?.length ?? 0, it.isTest));
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

export function toEntry(e: Evaluation, lessonType?: string, topic?: string | null, attachments = 0, isTest?: boolean): GradeEntry {
  const scale = scaleOf(e.value);
  return {
    id: e.id,
    value: e.value.trim(),
    scale,
    n: scale === "other" ? null : num(e.value),
    date: e.lesson.date,
    isTest: isTest ?? e.lesson.isTest,
    lessonType: lessonType ?? e.lesson.type.name,
    topic: topic ?? e.lesson.subject,
    attachments,
  };
}

export interface Averages {
  numeric: number | null;
  percent: number | null;
  numericCount: number;
  percentCount: number;
}

/** Plain mean per scale; words ("AP", "ns") are shown but never counted. */
export function averages(grades: GradeEntry[]): Averages {
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const nums = grades.filter((g) => g.scale === "numeric" && g.n != null).map((g) => g.n!);
  const pcts = grades.filter((g) => g.scale === "percent" && g.n != null).map((g) => g.n!);
  return { numeric: mean(nums), percent: mean(pcts), numericCount: nums.length, percentCount: pcts.length };
}

export interface Comparison {
  student: number;
  klass: number;
  /** 1-based place among classmates' averages (ties share the better place), if known. */
  place?: number;
  classSize?: number;
}

/** Per-discipline student/class averages from /evaluation-ratings, split by scale. */
export function ratingsByDiscipline(ratings: RatingsEntry[] | null | undefined) {
  const map = new Map<number, { numeric?: Comparison; percent?: Comparison }>();
  for (const entry of ratings ?? []) {
    const scale = entry.type === "Numeric" ? "numeric" : entry.type === "Percent" ? "percent" : null;
    if (!scale) continue;
    for (const v of entry.charts.averageEvaluationsByDisciplineChart?.chartValues ?? []) {
      const m = map.get(v.disciplineId) ?? {};
      m[scale] = { student: v.averageStudentEvaluation.value, klass: v.averageClassEvaluation.value };
      map.set(v.disciplineId, m);
    }
    for (const c of entry.charts.studentAverageEvaluationsCharts?.chartsByDiscipline ?? []) {
      const m = map.get(c.disciplineId)?.[scale];
      const vals = c.chartValues ?? [];
      const me = vals.find((v) => v.isCurrentStudent);
      if (!m || !me) continue;
      m.place = vals.filter((v) => v.evaluation.value > me.evaluation.value).length + 1;
      m.classSize = vals.length;
    }
  }
  return map;
}

export function ratingTotals(ratings: RatingsEntry[] | null | undefined): Comparison | null {
  const n = ratings?.find((r) => r.type === "Numeric")?.charts.averageEvaluationsByDisciplineChart;
  if (!n?.averageStudentEvaluationTotal || !n.averageClassEvaluationTotal) return null;
  return { student: n.averageStudentEvaluationTotal.value, klass: n.averageClassEvaluationTotal.value };
}

/** URL id for a subject: the disciplineId (unique per student in practice). */
export const subjectSlug = (j: Journal) => String(j.journalId.disciplineId);
