// Pure maths for grades. No runtime imports, so it can be checked with plain node.
//
// What E-klase does (worked out from evaluation_ratings, journal_reports and test_report_detail):
// - Each scale has its own plain mean; 1–10 grades and percentages are never mixed. Words (AP, ns, n) never count.
// - A total is the mean of the subject averages on that scale. The class total is the mean of the subjects' class
//   averages, so it is not exactly the mean of the classmates' totals.
// - "Weighted" is a third, separate 1–10 average: Σ weight·grade / Σ weight over the grades marked weighted (weights
//   come one by one from /evaluations/{id}, see lib/weights.ts). Unweighted grades do not count in it.
// - Averages are shown rounded half up to two decimals (8,125 → 8,13).
import type { GradeEntry, Scale } from "./data";

export type Scored = Exclude<Scale, "other">;
export interface Value {
  scale: Scale;
  n: number | null;
}

/** "8" and "7,5" are numeric (1–10); "57,5%" is percent; "AP", "ns", "i", "n", "ieskaitīts" are words. */
export function scaleOf(value: string): Scale {
  const v = value.trim();
  if (/^\d+([.,]\d+)?\s*%$/.test(v)) return "percent";
  if (/^\d+([.,]\d+)?$/.test(v)) return "numeric";
  return "other";
}

/** Lowest and highest grade on a scale. */
export const bounds = (scale: Scored) => (scale === "percent" ? { min: 0, max: 100 } : { min: 1, max: 10 });

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Half up to two decimals, as E-klase shows averages. */
export const round2 = (x: number) => Math.round(x * 100 + 1e-6) / 100;

export const valuesOn = (grades: Value[], scale: Scored) => grades.filter((g) => g.scale === scale && g.n != null).map((g) => g.n!);

export interface Averages {
  numeric: number | null;
  percent: number | null;
  numericCount: number;
  percentCount: number;
}

/** Plain mean per scale, as E-klase counts it. */
export function averages(grades: Value[]): Averages {
  const nums = valuesOn(grades, "numeric");
  const pcts = valuesOn(grades, "percent");
  return { numeric: mean(nums), percent: mean(pcts), numericCount: nums.length, percentCount: pcts.length };
}

// ---------------------------------------------------------------- percent → grade, for our own estimate only

/** Lowest percentage for each grade, as published with test reports (evaluationScaleItems). Anything lower is a 1. */
export const PERCENT_SCALE: readonly (readonly [grade: number, from: number])[] = [
  [10, 95], [9, 87], [8, 77], [7, 67], [6, 55], [5, 41], [4, 31], [3, 21], [2, 11], [1, 0],
];

export const percentToGrade = (p: number) => PERCENT_SCALE.find(([, from]) => p >= from)?.[0] ?? 1;

/** One 1–10 number per subject, for sorting: the real average, or the percentages converted where there are no grades. */
export const sortValue = (grades: Value[]) => averages(grades).numeric ?? mean(valuesOn(grades, "percent").map(percentToGrade)) ?? -1;

// ---------------------------------------------------------------- over time

export interface TrendPoint {
  date: string; // YYYY-MM-DD
  value: number;
}

const dayOf = (iso: string) => iso.slice(0, 10);

/**
 * Average over time, built the way E-klase builds totals: the mean of the subjects' running means, one point per day
 * with grades. The last point equals the total. With one subject it is simply that subject's running mean.
 * With `weights` the means are the weighted ones: only weighted grades count, and only subjects whose weights are all
 * known (see `weightedItems`).
 */
export function trend(subjects: GradeEntry[][], scale: Scored, weights?: Map<number, number>): TrendPoint[] {
  const events: { date: string; subject: number; n: number; w: number }[] = [];
  subjects.forEach((gs, i) => {
    if (weights && !weightedItems(gs, weights)) return;
    for (const g of gs) {
      if (g.scale !== scale || g.n == null || (weights && !g.isWeighted)) continue;
      events.push({ date: dayOf(g.date), subject: i, n: g.n, w: weights ? weights.get(g.id)! : 1 });
    }
  });
  events.sort((a, b) => a.date.localeCompare(b.date));
  const sums = new Map<number, { sum: number; w: number }>();
  const out: TrendPoint[] = [];
  events.forEach((e, i) => {
    const s = sums.get(e.subject) ?? { sum: 0, w: 0 };
    s.sum += e.n * e.w;
    s.w += e.w;
    sums.set(e.subject, s);
    if (events[i + 1]?.date !== e.date) out.push({ date: e.date, value: mean([...sums.values()].map((v) => v.sum / v.w))! });
  });
  return out;
}

// ---------------------------------------------------------------- class

/** 1-based place; equal averages share the better place (as studentPlace in journal reports). */
export const placeOf = (values: number[], mine: number) => values.filter((v) => v > mine).length + 1;

// ---------------------------------------------------------------- weighted

/** A grade that counts toward an average with some weight (1 for a plain mean, the percent share for a weighted one). */
export interface Item {
  n: number;
  w: number;
}

/** Σ w·n / Σ w, or null with nothing to average. */
export function weightedMean(items: Item[]): number | null {
  const W = items.reduce((a, x) => a + x.w, 0);
  return W > 0 ? items.reduce((a, x) => a + x.n * x.w, 0) / W : null;
}

export const plainItems = (values: number[]): Item[] => values.map((n) => ({ n, w: 1 }));

/**
 * The weighted 1–10 average, as E-klase counts it ("Svērtā"): only grades marked weighted, each by its weight from
 * /evaluations/{id} (checked against /evaluation-ratings: 9 at 10% and 6 at 15% give 7,2). Unweighted grades and
 * percentages don't count. Null while any weight is unknown or when there are no weighted grades.
 */
export function weightedItems(grades: (Value & { id: number; isWeighted: boolean })[], weights: Map<number, number>): Item[] | null {
  const ws = grades.filter((g) => g.isWeighted && g.scale === "numeric" && g.n != null);
  if (!ws.length || ws.some((g) => !weights.has(g.id))) return null;
  return ws.map((g) => ({ n: g.n!, w: weights.get(g.id)! }));
}

// ---------------------------------------------------------------- "Ko man vajag?"

/** The weight the next work most likely has: the most common one so far, the latest on a tie. */
export function likelyWeight(items: Item[]): number | null {
  const counts = new Map<number, number>();
  for (const x of items) counts.set(x.w, (counts.get(x.w) ?? 0) + 1);
  let best: number | null = null;
  for (const x of items) if (best == null || counts.get(x.w)! >= counts.get(best)!) best = x.w;
  return best;
}

const sums = (items: Item[]) => items.reduce((a, x) => ({ s: a.s + x.n * x.w, w: a.w + x.w }), { s: 0, w: 0 });

/** Does this weighted sum show as at least `target`? */
const reaches = (s: number, w: number, target: number) => w > 0 && round2(s / w) >= round2(target);

export const isReached = (items: Item[], target: number) => {
  const t = sums(items);
  return reaches(t.s, t.w, target);
};

/**
 * The lowest grade (whole grade, or whole percent) which, given in each of the next `count` works of weight `w`
 * (1 for a plain mean), makes the average show at least `target`. null = even the best grade isn't enough.
 */
export function lowestNeeded(items: Item[], target: number, count: number, scale: Scored, w = 1): number | null {
  const { min, max } = bounds(scale);
  const t = sums(items);
  for (let g = min; g <= max; g++) if (reaches(t.s + g * w * count, t.w + w * count, target)) return g;
  return null;
}

/** How many best grades in a row (each of weight `w`) reach `target`: 0 = already there, null = more than `limit`. */
export function bestNeeded(items: Item[], target: number, scale: Scored, w = 1, limit = 30): number | null {
  const { max } = bounds(scale);
  const t = sums(items);
  for (let k = 0; k <= limit; k++) if (reaches(t.s + max * w * k, t.w + w * k, target)) return k;
  return null;
}
