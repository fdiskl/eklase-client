// Pure maths for the Grades views: running averages for trend lines and the "Ko man vajag?" simulator.
import type { GradeEntry, Scale } from "./data";

export interface TrendPoint {
  date: string; // YYYY-MM-DD
  value: number;
}

const dayOf = (iso: string) => iso.slice(0, 10);

/** Running plain mean of one subject's grades on one scale, one point per day with grades. */
export function runningMean(grades: GradeEntry[], scale: Exclude<Scale, "other"> = "numeric"): TrendPoint[] {
  const out: TrendPoint[] = [];
  let sum = 0;
  let n = 0;
  for (const g of grades) {
    if (g.scale !== scale || g.n == null) continue;
    sum += g.n;
    n++;
    const date = dayOf(g.date);
    const last = out[out.length - 1];
    if (last?.date === date) last.value = sum / n;
    else out.push({ date, value: sum / n });
  }
  return out;
}

/**
 * Overall average over time, built the way E-klase builds the total: the mean of the subject averages.
 * On each day that has a grade, every subject that has numeric grades so far contributes its running mean,
 * so the last point equals the overall average shown in the hero.
 */
export function overallTrend(subjects: GradeEntry[][]): TrendPoint[] {
  const events: { date: string; subject: number; n: number }[] = [];
  subjects.forEach((gs, i) => {
    for (const g of gs) if (g.scale === "numeric" && g.n != null) events.push({ date: dayOf(g.date), subject: i, n: g.n });
  });
  events.sort((a, b) => a.date.localeCompare(b.date));
  const sums = new Map<number, { sum: number; n: number }>();
  const out: TrendPoint[] = [];
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    const s = sums.get(e.subject) ?? { sum: 0, n: 0 };
    s.sum += e.n;
    s.n++;
    sums.set(e.subject, s);
    if (events[i + 1]?.date === e.date) continue;
    let total = 0;
    for (const v of sums.values()) total += v.sum / v.n;
    out.push({ date: e.date, value: total / sums.size });
  }
  return out;
}

// ---------------------------------------------------------------- what-if

/** Averages round half up to two decimals on the report, so 8,995 already shows as 9,00. */
const EPS = 0.005 - 1e-9;

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * How many more 10s are needed to reach `target` (as shown with two decimals), starting from `values`.
 * 0 = already there; null = can't be reached (target above 10, or 10 when there's already a lower grade).
 */
export function tensNeeded(values: number[], target: number, best = 10): number | null {
  const sum = values.reduce((a, b) => a + b, 0);
  const n = values.length;
  const t = target - EPS;
  if (n && sum / n >= t) return 0;
  if (best <= t) return null;
  // (sum + best·k) / (n + k) ≥ t  ⇔  k ≥ (t·n − sum) / (best − t)
  return Math.max(1, Math.ceil((t * n - sum) / (best - t) - 1e-9));
}
