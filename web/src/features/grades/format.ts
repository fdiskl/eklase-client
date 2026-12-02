import { fmtNum } from "../../lib/format";
import type { Scale } from "./data";
import { round2 } from "./stats";

/** Average as E-klase writes it: "8,44" / "56,0%" / "90,91%". */
export function fmtAvg(n: number, scale: Scale) {
  const r = round2(n);
  return scale === "percent" ? `${fmtNum(r, Math.abs(r * 10 - Math.round(r * 10)) < 1e-6 ? 1 : 2)}%` : fmtNum(r, 2);
}

/** Average difference as shown: rounded to two decimals on both sides, so "0,00" counts as equal. */
export const diffOf = (student: number, klass: number) => round2(round2(student) - round2(klass));

/** "+0,06" / "−6,1%" style signed difference ("pp" for percentages). */
export function fmtDiff(d: number, scale: Scale) {
  const sign = d > 0 ? "+" : d < 0 ? "−" : "";
  return scale === "percent" ? `${sign}${fmtNum(Math.abs(d), 1)} pp` : `${sign}${fmtNum(Math.abs(d), 2)}`;
}
