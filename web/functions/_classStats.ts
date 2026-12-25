// Shared class statistics. When an account with E-klase's Ģimenes komplekts loads its journal reports or ratings, the
// proxy keeps the class part of the answer (class averages, classmates' averages as an anonymous sorted list) in D1.
// Accounts without the subscription read it back through /api/class-stats for the class and subjects E-klase says
// they're in. Only what E-klase itself answered is stored, never anything a client sends, and never the uploader's
// own values or which of the list was theirs.
import { API } from "./_eklase";
import type { SqlDatabase } from "./_types";

export interface StatsEnv {
  DB?: SqlDatabase;
}

/** One distribution: the class average and every classmate's average, best first. */
export interface Dist {
  klass: number | null;
  values: number[];
}

/** What is kept from a journal report, by scale. */
export type JournalStats = Partial<Record<"numeric" | "percent" | "weighted" | "achievable", Dist>>;

/** What is kept from /evaluation-ratings, by scale: the overall figures and each discipline's. */
export type RatingStats = Partial<Record<"numeric" | "percent" | "weighted", { total: Dist | null; disciplines: Record<string, Dist> }>>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const INT = /^\d+$/;
/** Don't rewrite a row more often than this: a premium page load asks for every subject at once. */
const FRESH_MS = 10 * 60_000;
/** A list of more than this many "classmates" isn't a class; refuse rather than store something odd. */
const MAX_VALUES = 80;

type Num = { value?: unknown } | null | undefined;
const n = (x: Num) => (typeof x?.value === "number" && Number.isFinite(x.value) ? x.value : null);
const nums = (xs: unknown): number[] | null => {
  if (!Array.isArray(xs) || xs.length > MAX_VALUES) return null;
  const out = xs.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  return out.sort((a, b) => b - a);
};

// ---------------------------------------------------------------- anonymise

interface RawChart {
  chartItems?: unknown;
  averageClassEvaluation?: Num;
}

export function journalStats(body: unknown): JournalStats | null {
  const charts = (body as { charts?: Record<string, RawChart | null> } | null)?.charts;
  if (!charts) return null;
  const out: JournalStats = {};
  const map = { numeric: "decimalChartData", percent: "percentChartData", weighted: "weightedChartData", achievable: "achievableResultChartData" } as const;
  for (const [scale, key] of Object.entries(map) as [keyof JournalStats, string][]) {
    const c = charts[key];
    const values = nums(c?.chartItems);
    if (!c || !values?.length) continue;
    out[scale] = { klass: n(c.averageClassEvaluation), values };
  }
  return Object.keys(out).length ? out : null;
}

interface RawRatings {
  type?: string;
  charts?: {
    averageEvaluationsByDisciplineChart?: { chartValues?: { disciplineId?: number; averageClassEvaluation?: Num }[] | null; averageClassEvaluationTotal?: Num } | null;
    studentAverageEvaluationsCharts?: {
      chartsByDiscipline?: { disciplineId?: number; averageClassEvaluationTotal?: Num; chartValues?: { evaluation?: Num }[] | null }[] | null;
      summaryChartForAllDisciplines?: { averageClassEvaluationTotal?: Num; chartValues?: { evaluation?: Num }[] | null } | null;
    } | null;
  } | null;
}

export function ratingStats(body: unknown): RatingStats | null {
  if (!Array.isArray(body)) return null;
  const out: RatingStats = {};
  const scales = { Numeric: "numeric", Percent: "percent", Weighted: "weighted" } as const;
  for (const entry of body as RawRatings[]) {
    const scale = scales[entry?.type as keyof typeof scales];
    if (!scale || !entry.charts) continue;
    const avgs = entry.charts.averageEvaluationsByDisciplineChart;
    const per = entry.charts.studentAverageEvaluationsCharts;
    const disciplines: Record<string, Dist> = {};
    for (const d of per?.chartsByDiscipline ?? []) {
      const values = nums((d.chartValues ?? []).map((v) => n(v.evaluation)));
      if (typeof d.disciplineId !== "number" || !values?.length) continue;
      const klass = n(d.averageClassEvaluationTotal) ?? n(avgs?.chartValues?.find((v) => v.disciplineId === d.disciplineId)?.averageClassEvaluation);
      disciplines[d.disciplineId] = { klass, values };
    }
    const sum = per?.summaryChartForAllDisciplines;
    const totalValues = nums((sum?.chartValues ?? []).map((v) => n(v.evaluation)));
    const total = totalValues?.length ? { klass: n(sum?.averageClassEvaluationTotal) ?? n(avgs?.averageClassEvaluationTotal), values: totalValues } : null;
    if (total || Object.keys(disciplines).length) out[scale] = { total, disciplines };
  }
  return Object.keys(out).length ? out : null;
}

// ---------------------------------------------------------------- capture (called by the proxy)

async function save(db: SqlDatabase, classId: number, kind: string, from: string, to: string, data: unknown) {
  const now = Date.now();
  await db
    .prepare(
      "INSERT INTO class_stats (class_id, kind, period_from, period_to, data, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) " +
        "ON CONFLICT (class_id, kind, period_from, period_to) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at " +
        "WHERE class_stats.updated_at < excluded.updated_at - ?7",
    )
    .bind(classId, kind, from, to, JSON.stringify(data), now, FRESH_MS)
    .run();
}

// token+profile -> class, for this isolate, so repeated ratings loads don't each ask /user again.
const classes = new Map<string, number>();

/** The class E-klase answers for with these profile headers (none = the account's default profile). */
export async function classOf(token: string, profile: Record<string, string>): Promise<number | null> {
  const key = `${token.slice(-32)}|${profile["x-profile-id"] ?? ""}|${profile["x-class-id"] ?? ""}`;
  const known = classes.get(key);
  if (known != null) return known;
  const id = await askClass(token, profile);
  if (id != null) {
    if (classes.size > 500) classes.clear();
    classes.set(key, id);
  }
  return id;
}

async function askClass(token: string, profile: Record<string, string>): Promise<number | null> {
  const res = await fetch(`${API}/user`, { headers: { ...profile, Accept: "application/json", Authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  const id = ((await res.json()) as { class?: { id?: unknown } } | null)?.class?.id;
  return typeof id === "number" ? id : null;
}

/**
 * Keep the class part of a successful /journal-reports or /evaluation-ratings answer. `path` is the proxied path,
 * `query` its search params, `body` the parsed JSON. Only plain requests count (a filter would change the numbers).
 */
export async function capture(env: StatsEnv, path: string, query: URLSearchParams, body: unknown, token: string, profile: Record<string, string>) {
  if (!env.DB) return;
  if (path === "journal-reports") {
    const [from, to, classId, disciplineId, groupIndex, joinedGroupId] = ["from", "to", "classId", "disciplineId", "groupIndex", "joinedGroupId"].map((k) => query.get(k) ?? "");
    if (!DATE.test(from) || !DATE.test(to) || ![classId, disciplineId, groupIndex, joinedGroupId].every((v) => INT.test(v)) || [...query.keys()].length !== 6) return;
    const stats = journalStats(body);
    if (stats) await save(env.DB, Number(classId), `j:${disciplineId}:${groupIndex}:${joinedGroupId}`, from, to, stats);
    return;
  }
  if (path === "evaluation-ratings") {
    const from = query.get("datePeriodModel.from") ?? "";
    const to = query.get("datePeriodModel.to") ?? "";
    if (!DATE.test(from) || !DATE.test(to) || query.get("includeSameLevelClasses") !== "false" || [...query.keys()].length !== 3) return;
    const stats = ratingStats(body);
    if (!stats) return;
    const classId = await classOf(token, profile);
    if (classId != null) await save(env.DB, classId, "ratings", from, to, stats);
  }
}
