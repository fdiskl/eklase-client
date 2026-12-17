// Class statistics shared by classmates with the Ģimenes komplekts (functions/_classStats.ts, GET /api/class-stats).
// For accounts without it: the anonymous list of classmates' averages, with this student's own average (worked out
// from the diary) put in place of the nearest value, so the "Klasē" views work as they do with the subscription.
import { queryOptions } from "@tanstack/react-query";
import { appGet } from "../../lib/api";
import { round2, type Scored } from "./stats";
import type { ChartNumber, JournalChartData, JournalId, RatingsEntry } from "./types";

export interface Dist {
  klass: number | null;
  values: number[];
}
export type JournalStats = Partial<Record<"numeric" | "percent" | "weighted" | "achievable", Dist>>;
export type RatingStats = Partial<Record<"numeric" | "percent" | "weighted", { total: Dist | null; disciplines: Record<string, Dist> }>>;

interface Stamped<T> {
  data: T;
  /** ms */
  updatedAt: number;
}
export interface ClassStats {
  ratings: Stamped<RatingStats> | null;
  journals: Record<string, Stamped<JournalStats>>;
}

export const classStatsQuery = (from: string, to: string) =>
  queryOptions({
    queryKey: ["class-stats", from, to],
    queryFn: () => appGet<ClassStats>("/class-stats", { from, to }),
    staleTime: 10 * 60_000,
  });

export const journalKey = (id: JournalId) => `${id.classId}:${id.disciplineId}:${id.groupIndex}:${id.joinedGroupId}`;

const chartNumber = (value: number, scale: Scored): ChartNumber => {
  const v = round2(value);
  return { value: v, stringValue: `${String(v).replace(".", ",")}${scale === "percent" ? "%" : ""}` };
};

/**
 * Put `mine` into the class list: it replaces the value nearest to it (that one is this student's, give or take what
 * changed since the list was saved), then the list is sorted again. Ties share the better place, as in E-klase.
 */
export function placeMine(values: number[], mine: number) {
  const list = [...values];
  let nearest = 0;
  list.forEach((v, i) => Math.abs(v - mine) < Math.abs(list[nearest] - mine) && (nearest = i));
  list[nearest] = round2(mine);
  list.sort((a, b) => b - a);
  const index = list.indexOf(round2(mine));
  return { values: list, index, place: index + 1 };
}

/** A journal chart from a shared list. Without an own value there is no place, only the class average. */
export function chartFrom(d: Dist | undefined, mine: number | null, scale: Scored): JournalChartData | null {
  if (!d?.values.length) return null;
  const klass = d.klass != null ? chartNumber(d.klass, scale) : null;
  if (mine == null) return { chartItems: d.values, studentPlace: 0, indexOfStudentEvaluation: -1, averageClassEvaluation: klass, studentEvaluation: null };
  const p = placeMine(d.values, mine);
  return { chartItems: p.values, studentPlace: p.place, indexOfStudentEvaluation: p.index, averageClassEvaluation: klass, studentEvaluation: chartNumber(mine, scale) };
}

/** Own averages per discipline id and overall, per scale. */
export type Mine = Record<Scored, { total: number | null; byDiscipline: Map<number, { name: string; value: number }> }>;

/**
 * /evaluation-ratings rebuilt from the shared lists and this student's own averages. The weighted scale is left out:
 * the weights of every grade would be needed to know where this student stands there.
 */
export function ratingsFrom(shared: RatingStats, mine: Mine): RatingsEntry[] {
  const out: RatingsEntry[] = [];
  for (const [scale, type] of [["numeric", "Numeric"], ["percent", "Percent"]] as const) {
    const s = shared[scale];
    const m = mine[scale];
    if (!s) continue;
    const rows = [...m.byDiscipline].flatMap(([id, { name, value }]) => {
      const d = s.disciplines[id];
      if (!d?.values.length || d.klass == null) return [];
      const p = placeMine(d.values, value);
      return [{ id, name, value, d, p }];
    });
    const total = s.total?.values.length && m.total != null ? { d: s.total, p: placeMine(s.total.values, m.total) } : null;
    if (!rows.length && !total) continue;
    const marked = (values: number[], index: number) => values.map((v, i) => ({ evaluation: chartNumber(v, scale), isCurrentStudent: i === index }));
    out.push({
      type,
      charts: {
        averageEvaluationsByDisciplineChart: {
          chartValues: rows.map((r) => ({
            disciplineId: r.id,
            disciplineName: r.name,
            averageClassEvaluation: chartNumber(r.d.klass!, scale),
            averageStudentEvaluation: chartNumber(r.value, scale),
            isStudentEvaluationHigherOrEqualToClassEvaluation: r.value >= r.d.klass!,
          })),
          averageClassEvaluationTotal: s.total?.klass != null ? chartNumber(s.total.klass, scale) : null,
          averageStudentEvaluationTotal: m.total != null ? chartNumber(m.total, scale) : null,
        },
        studentAverageEvaluationsCharts: {
          chartsByDiscipline: rows.map((r) => ({
            disciplineId: r.id,
            disciplineName: r.name,
            averageClassEvaluationTotal: chartNumber(r.d.klass!, scale),
            chartValues: marked(r.p.values, r.p.index),
          })),
          summaryChartForAllDisciplines: total
            ? { averageClassEvaluationTotal: total.d.klass != null ? chartNumber(total.d.klass, scale) : null, chartValues: marked(total.p.values, total.p.index) }
            : null,
        },
      },
    });
  }
  return out;
}

// ---------------------------------------------------------------- single grades and tests

/** A grade's class results, as /evaluations/{id} gives them. */
export interface GradeStatistics {
  chartItems: number[];
  studentPlace: number;
  indexOfStudentEvaluation: number;
  averageClassEvaluation: string;
}

/** The fields of a test report this reads; both features' TestReport types have them. */
interface ReportLike {
  chartItems: unknown[] | null;
  /** Ours: no class side worth showing, so only the student's own figures. */
  noClass?: boolean;
}

/** Fewer than two results isn't a class: just this student's own (often the only one marked so far). */
const isClass = (n: number | undefined) => (n ?? 0) >= 2;

/**
 * A grade's class side for its sheet, for every account: E-klase's own results when they cover more than this
 * student, else none, so the sheet shows just the student's result instead of "1. vieta no 1".
 */
export function gradeClass<R extends ReportLike>(
  d: { statistics?: (Omit<GradeStatistics, "chartItems"> & { chartItems: number[] | null }) | null } | undefined,
  r: R | null | undefined,
) {
  const stats = d?.statistics && isClass(d.statistics.chartItems?.length) ? (d.statistics as GradeStatistics) : null;
  const report = r && !isClass(r.chartItems?.length) ? { ...r, noClass: true } : r;
  return { stats, report };
}
