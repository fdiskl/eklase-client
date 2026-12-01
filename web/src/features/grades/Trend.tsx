import { useId } from "react";
import { dayMonthShort, fmtNum, parseDate } from "../../lib/format";
import type { TrendPoint } from "./stats";
import { useWidth } from "./useWidth";
import s from "./Trend.module.css";

export const MONTHS = ["janv.", "febr.", "marts", "apr.", "maijs", "jūn.", "jūl.", "aug.", "sept.", "okt.", "nov.", "dec."];
export const ts = (iso: string) => parseDate(iso.length === 10 ? `${iso}T00:00:00` : iso).getTime();

/** Month starts between t0 and t1, for x-axis labels. */
export function monthTicks(t0: number, t1: number) {
  const out: { t: number; label: string }[] = [];
  const d = new Date(t0);
  d.setDate(1);
  if (d.getTime() < t0) d.setMonth(d.getMonth() + 1);
  while (d.getTime() <= t1) {
    out.push({ t: d.getTime(), label: MONTHS[d.getMonth()] });
    d.setMonth(d.getMonth() + 1);
  }
  return out;
}

/** Text alternative for a trend line: where it started, its high and low, and where it is now. */
export function trendSummary(points: TrendPoint[], what: string) {
  if (!points.length) return "";
  const first = points[0];
  const last = points[points.length - 1];
  const hi = points.reduce((a, b) => (b.value > a.value ? b : a));
  const lo = points.reduce((a, b) => (b.value < a.value ? b : a));
  return (
    `${what}: ${dayMonthShort(first.date)} ${fmtNum(first.value, 2)}, ` +
    `augstākā ${fmtNum(hi.value, 2)} (${dayMonthShort(hi.date)}), zemākā ${fmtNum(lo.value, 2)} (${dayMonthShort(lo.date)}), ` +
    `tagad ${fmtNum(last.value, 2)}.`
  );
}

/** The overall average over the period: a line with a soft area fill. */
export function TrendChart({ points, from, to }: { points: TrendPoint[]; from: string; to: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const gid = useId();
  const H = 104;
  const pad = { l: 26, r: 10, t: 10, b: 22 };
  const vals = points.map((p) => p.value);
  let lo = Math.floor((Math.min(...vals) - 0.15) * 2) / 2;
  let hi = Math.ceil((Math.max(...vals) + 0.15) * 2) / 2;
  if (hi - lo < 1) {
    const mid = (hi + lo) / 2;
    lo = mid - 0.5;
    hi = mid + 0.5;
  }
  lo = Math.max(1, lo);
  hi = Math.min(10, hi);

  const t0 = ts(from);
  const tLast = ts(points[points.length - 1].date);
  const t1 = Math.max(Math.min(ts(to), Date.now()), tLast, t0 + 14 * 86_400_000);
  const iw = Math.max(0, width - pad.l - pad.r);
  const ih = H - pad.t - pad.b;
  const x = (t: number) => pad.l + ((t - t0) / (t1 - t0)) * iw;
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * ih;

  // Hold each value until the next day with grades, and carry the last one to today.
  const xy = points.map((p) => [x(ts(p.date)), y(p.value)] as const);
  const line = xy.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join("");
  const endX = x(t1);
  const lastY = xy[xy.length - 1][1];
  const full = `${line}L${endX.toFixed(1)},${lastY.toFixed(1)}`;
  const area = `${full}L${endX.toFixed(1)},${pad.t + ih}L${xy[0][0].toFixed(1)},${pad.t + ih}Z`;

  const step = hi - lo > 2 ? 1 : 0.5;
  const guides: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) guides.push(v);
  const months = monthTicks(t0, t1);
  const every = iw / Math.max(1, months.length) < 44 ? 2 : 1;

  return (
    <div ref={ref} className={s.trend}>
      {width > 0 && (
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={trendSummary(points, "Vidējā atzīme laika gaitā")}>
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--accent)" stopOpacity="0.22" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {guides.map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={width - pad.r} y1={y(v)} y2={y(v)} className={s.grid} />
              <text x={pad.l - 6} y={y(v)} dy="0.32em" textAnchor="end" className={s.axis}>
                {fmtNum(v, v % 1 ? 1 : 0)}
              </text>
            </g>
          ))}
          {months.map((m, i) =>
            i % every || x(m.t) > width - pad.r - 26 ? null : (
              <text key={m.t} x={x(m.t)} y={H - 4} className={s.axis}>
                {m.label}
              </text>
            ),
          )}
          <path d={area} fill={`url(#${gid})`} />
          <path d={full} className={s.line} />
          <circle cx={xy[xy.length - 1][0]} cy={lastY} r={4} className={s.end} />
        </svg>
      )}
    </div>
  );
}

/** Tiny line of one subject's grades in order (evenly spaced), ending in a dot. Decorative: the pills carry the values. */
export function Sparkline({ values, min: floor, max }: { values: number[]; min: number; max: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const H = 36;
  // Keep the top of the scale fixed but zoom the bottom in, so 9 → 8 is visible without turning into a cliff.
  const span = max - floor;
  const min = Math.max(floor, Math.min(...values) - span * 0.15);
  const pad = 4;
  const x = (i: number) => pad + (i / Math.max(1, values.length - 1)) * (width - pad * 2);
  const y = (v: number) => pad + (1 - (v - min) / (max - min || 1)) * (H - pad * 2);
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <div ref={ref} className={s.spark} aria-hidden>
      {width > 0 && values.length > 1 && (
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`}>
          <line x1={pad} x2={width - pad} y1={H - pad} y2={H - pad} className={s.base} />
          <polyline points={pts} className={s.sparkLine} />
          <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={3} className={s.sparkEnd} />
        </svg>
      )}
    </div>
  );
}
