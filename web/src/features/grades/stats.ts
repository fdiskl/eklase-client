// Pure maths for grades. No runtime imports, so it can be checked with plain node.
//
// What E-klase does (worked out from evaluation_ratings, journal_reports and test_report_detail):
// - Each scale has its own plain mean; 1–10 grades and percentages are never mixed. Words (AP, ns, n) never count.
// - A total is the mean of the subject averages on that scale. The class total is the mean of the subjects' class
//   averages, so it is not exactly the mean of the classmates' totals.
// - "Weighted" is a third, separate 1–10 average: Σ weight·grade / Σ weight over the grades that carry a weight.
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
/** Lowest percentage that converts to `grade` or better. */
export const gradeToPercent = (grade: number) => PERCENT_SCALE.find(([g]) => g === grade)?.[1] ?? 100;

/** Every grade on the 1–10 scale, percentages converted one by one. */
export const converted = (grades: Value[]) => [...valuesOn(grades, "numeric"), ...valuesOn(grades, "percent").map(percentToGrade)];

/** Our estimate of one average over both scales; null when there are no percentages to bring in. */
export const estimate = (grades: Value[]) => (grades.some((g) => g.scale === "percent") ? mean(converted(grades)) : null);

/** One 1–10 number per subject, for sorting: the real average, or the estimate where only percentages exist. */
export const sortValue = (grades: Value[]) => averages(grades).numeric ?? estimate(grades) ?? -1;

// ---------------------------------------------------------------- over time

export interface TrendPoint {
  date: string; // YYYY-MM-DD
  value: number;
}

const dayOf = (iso: string) => iso.slice(0, 10);

/**
 * Average over time, built the way E-klase builds totals: the mean of the subjects' running means, one point per day
 * with grades. The last point equals the total. With one subject it is simply that subject's running mean.
 */
export function trend(subjects: GradeEntry[][], scale: Scored): TrendPoint[] {
  const events: { date: string; subject: number; n: number }[] = [];
  subjects.forEach((gs, i) => {
    for (const g of gs) if (g.scale === scale && g.n != null) events.push({ date: dayOf(g.date), subject: i, n: g.n });
  });
  events.sort((a, b) => a.date.localeCompare(b.date));
  const sums = new Map<number, { sum: number; n: number }>();
  const out: TrendPoint[] = [];
  events.forEach((e, i) => {
    const s = sums.get(e.subject) ?? { sum: 0, n: 0 };
    s.sum += e.n;
    s.n++;
    sums.set(e.subject, s);
    if (events[i + 1]?.date !== e.date) out.push({ date: e.date, value: mean([...sums.values()].map((v) => v.sum / v.n))! });
  });
  return out;
}

// ---------------------------------------------------------------- class

/** 1-based place; equal averages share the better place (as studentPlace in journal reports). */
export const placeOf = (values: number[], mine: number) => values.filter((v) => v > mine).length + 1;

// ---------------------------------------------------------------- "Ko man vajag?"

/** Does this sum over this many grades show as at least `target`? */
const reaches = (sum: number, n: number, target: number) => n > 0 && round2(sum / n) >= round2(target);

export const isReached = (values: number[], target: number) => reaches(values.reduce((a, b) => a + b, 0), values.length, target);

/**
 * The lowest grade (whole grade, or whole percent) which, given in each of the next `count` works, makes the average
 * show at least `target`. null = even the best grade isn't enough.
 */
export function lowestNeeded(values: number[], target: number, count: number, scale: Scored): number | null {
  const { min, max } = bounds(scale);
  const sum = values.reduce((a, b) => a + b, 0);
  for (let g = min; g <= max; g++) if (reaches(sum + g * count, values.length + count, target)) return g;
  return null;
}

/** How many best grades in a row reach `target`: 0 = already there, null = more than `limit`. */
export function bestNeeded(values: number[], target: number, scale: Scored, limit = 30): number | null {
  const { max } = bounds(scale);
  const sum = values.reduce((a, b) => a + b, 0);
  for (let k = 0; k <= limit; k++) if (reaches(sum + max * k, values.length + k, target)) return k;
  return null;
}
