import { fmtNum } from "../../lib/format";
import type { Scale } from "./data";

/** Average as the school writes it: "8,44" / "56,0%". */
export function fmtAvg(n: number, scale: Scale) {
  return scale === "percent" ? `${fmtNum(n, 1)}%` : fmtNum(n, 2);
}

/** Domain of a grading scale for bars and charts. */
export const scaleMax = (scale: Scale) => (scale === "percent" ? 100 : 10);
