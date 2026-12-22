import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { said } from "../../lib/children";
import { dayMonthShort, fmtNum, parseDate } from "../../lib/format";
import { gradeColor } from "../../ui/Grade";
import type { GradeEntry } from "./data";
import { fmtAvg } from "./format";
import { bounds, type Scored, type TrendPoint } from "./stats";
import { useWidth } from "./useWidth";

const MONTHS = ["janv.", "febr.", "marts", "apr.", "maijs", "jūn.", "jūl.", "aug.", "sept.", "okt.", "nov.", "dec."];
const ts = (iso: string) => parseDate(iso.length === 10 ? `${iso}T00:00:00` : iso).getTime();

function monthTicks(t0: number, t1: number) {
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

interface Props {
  scale: Scored;
  from: string;
  to: string;
  /** Your average over time. */
  avg: TrendPoint[];
  classAvg?: number | null;
  /** Single grades as dots (subject chart). Without them the y axis zooms in on the line. */
  grades?: GradeEntry[];
  onPick?: (id: number) => void;
  height?: number;
  label: string;
  /** Which average the lines are, where both exist: names them so. */
  kind?: "weighted" | "plain";
}

/**
 * Your running average as a solid line, the class average as a dashed one, both named at their right end. Grades, if
 * given, are dots: tests solid, other work hollow. Pointer or arrow keys move a crosshair; Enter or click opens a grade.
 */
export function LineChart({ scale, from, to, avg, classAvg, grades, onPick, height: H = 200, label, kind }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  // The right margin holds the two end names, clear of every point and line.
  const pad = { l: 32, r: scale === "percent" ? 50 : 40, t: 14, b: 24 };
  const full = bounds(scale);

  let { min: lo, max: hi } = full;
  let ticks = scale === "percent" ? [0, 25, 50, 75, 100] : [2, 4, 6, 8, 10];
  if (!grades) {
    const vs = [...avg.map((p) => p.value), ...(classAvg != null ? [classAvg] : [])];
    const step = scale === "percent" ? 10 : 1;
    lo = Math.max(full.min, Math.floor((Math.min(...vs) - step * 0.25) / step) * step);
    hi = Math.min(full.max, Math.ceil((Math.max(...vs) + step * 0.25) / step) * step);
    const n = Math.round((hi - lo) / step);
    const every = Math.ceil(n / 4);
    ticks = Array.from({ length: n + 1 }, (_, i) => lo + i * step).filter((_, i) => i % every === 0);
  }

  const t0 = ts(from);
  const last = avg[avg.length - 1];
  const tLast = Math.max(last ? ts(last.date) : t0, ...(grades ?? []).map((g) => ts(g.date)));
  const t1 = Math.max(Math.min(ts(to), Date.now()), tLast, t0 + 14 * 86_400_000);
  const right = width - pad.r;
  const x = (t: number) => pad.l + ((t - t0) / (t1 - t0)) * Math.max(0, right - pad.l - 8);
  const y = (v: number) => pad.t + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (H - pad.t - pad.b);

  // What the crosshair snaps to: single grades if shown, the average's days otherwise.
  const stops = grades
    ? grades.map((g) => ({ cx: x(ts(g.date)), cy: y(g.n!), g, value: g.value, date: g.date, avg: avg.filter((p) => p.date <= g.date.slice(0, 10)).pop()?.value }))
    : avg.map((p) => ({ cx: x(ts(p.date)), cy: y(p.value), g: null, value: fmtAvg(p.value, scale), date: p.date, avg: undefined }));
  const at = active != null ? stops[active] : undefined;

  const nearest = (e: PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - b.left;
    const py = e.clientY - b.top;
    let best = 0;
    stops.forEach((s, i) => {
      const d = (s: { cx: number; cy: number }) => Math.abs(s.cx - px) * 4 + Math.abs(s.cy - py);
      if (d(s) < d(stops[best])) best = i;
    });
    setActive(stops.length ? best : null);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      setActive((a) => (a == null ? stops.length - 1 : Math.min(stops.length - 1, Math.max(0, a + (e.key === "ArrowRight" ? 1 : -1)))));
    } else if (e.key === "Enter" && at?.g) onPick?.(at.g.id);
  };

  const line = avg.map((p, i) => `${i ? "L" : "M"}${x(ts(p.date)).toFixed(1)},${y(p.value).toFixed(1)}`).join("") + (last ? `L${x(t1).toFixed(1)},${y(last.value).toFixed(1)}` : "");
  const months = monthTicks(t0, t1);
  const every = (right - pad.l) / Math.max(1, months.length) < 44 ? 2 : 1;
  // Each name sits level with where its line ends; two that would overlap are pushed apart around their midpoint.
  const ends = [
    ...(last ? [{ name: said("tu", "bērns"), v: last.value }] : []),
    ...(classAvg != null ? [{ name: "klase", v: classAvg }] : []),
  ]
    .map((e) => ({ ...e, at: y(e.v) }))
    .sort((a, b) => b.v - a.v);
  const GAP = 36;
  if (ends.length === 2 && ends[1].at - ends[0].at < GAP) {
    const mid = Math.min(H - pad.b - GAP / 2, Math.max(GAP, (ends[0].at + ends[1].at) / 2));
    ends[0].at = mid - GAP / 2;
    ends[1].at = mid + GAP / 2;
  }
  const name = kind === "weighted" ? "svērtā vidējā" : kind === "plain" ? "parastā vidējā" : "vidējā";
  const mine = `${said("Tava", "Bērna")} ${name}`;

  return (
    <figure>
      <div
        ref={ref}
        className="relative rounded-md"
        style={{ height: H }}
        tabIndex={stops.length ? 0 : undefined}
        role="group"
        aria-label={`${label}. ${last ? `${mine} ${fmtAvg(last.value, scale)}. ` : ""}${classAvg != null ? `Klases ${name} ${fmtAvg(classAvg, scale)}. ` : ""}Ar bultiņām vari apskatīt katru punktu.`}
        onPointerMove={nearest}
        onPointerDown={nearest}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={onKey}
        onClick={() => at?.g && onPick?.(at.g.id)}
      >
        {width > 0 && (
          <svg aria-hidden width={width} height={H} className={at?.g && onPick ? "block cursor-pointer overflow-visible" : "block overflow-visible"}>
            {ticks.map((v) => (
              <g key={v}>
                <line x1={pad.l} x2={right} y1={y(v)} y2={y(v)} stroke="var(--rule)" />
                <text x={pad.l - 8} y={y(v)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
                  {fmtNum(v, 0)}
                  {scale === "percent" ? "%" : ""}
                </text>
              </g>
            ))}
            {months.map((m, i) =>
              i % every || x(m.t) > right - 26 ? null : (
                <text key={m.t} x={x(m.t)} y={H - 5} className="fill-muted-foreground text-[11px]">
                  {m.label}
                </text>
              ),
            )}
            {at && <line x1={at.cx} x2={at.cx} y1={pad.t} y2={H - pad.b} stroke="var(--rule-strong)" />}
            {classAvg != null && <line x1={pad.l} x2={right} y1={y(classAvg)} y2={y(classAvg)} stroke="var(--pencil)" strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" />}
            {last && <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />}
            {!grades && last && <circle cx={x(t1)} cy={y(last.value)} r={4} fill="var(--accent)" stroke="var(--sheet)" strokeWidth={2} />}
            {stops.map((p, i) =>
              p.g ? (
                <circle
                  key={p.g.id}
                  cx={p.cx}
                  cy={p.cy}
                  r={(p.g.isTest ? 6 : 4.5) + (i === active ? 1.5 : 0)}
                  fill={p.g.isTest ? gradeColor(p.g.value) : "var(--sheet)"}
                  stroke={p.g.isTest ? "var(--sheet)" : gradeColor(p.g.value)}
                  strokeWidth={p.g.isTest ? 2 : 2.5}
                />
              ) : i === active ? (
                <circle key={p.date} cx={p.cx} cy={p.cy} r={5} fill="var(--accent)" stroke="var(--sheet)" strokeWidth={2} />
              ) : null,
            )}
            {ends.map((e) => (
              <text key={e.name} x={right + 6} y={e.at - 2} className="fill-foreground text-xs font-semibold tabular-nums">
                {e.name}
                <tspan x={right + 6} dy="1.15em">
                  {fmtAvg(e.v, scale)}
                </tspan>
              </text>
            ))}
          </svg>
        )}
        {at && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 w-max max-w-56 rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md"
            style={{ top: Math.max(0, at.cy - 64), ...(at.cx > width / 2 ? { right: width - at.cx + 10 } : { left: at.cx + 10 }) }}
          >
            <p className="text-sm font-semibold">{at.value}</p>
            <p className="text-muted-foreground">
              {dayMonthShort(at.date)}
              {at.g && `, ${at.g.lessonType.toLocaleLowerCase("lv")}`}
            </p>
            {at.avg != null && <p className="text-muted-foreground">{name} pēc tās {fmtAvg(at.avg, scale)}</p>}
          </div>
        )}
      </div>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <svg aria-hidden width="20" height="8">
            <line x1="1" x2="19" y1="4" y2="4" stroke="var(--accent)" strokeWidth={2.25} strokeLinecap="round" />
          </svg>
          {mine.toLocaleLowerCase("lv")}
        </span>
        {classAvg != null && (
          <span className="inline-flex items-center gap-1.5">
            <svg aria-hidden width="20" height="8">
              <line x1="1" x2="19" y1="4" y2="4" stroke="var(--pencil)" strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" />
            </svg>
            klases {name} tagad
          </span>
        )}
        {grades && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <svg aria-hidden width="14" height="14">
                <circle cx="7" cy="7" r="5.5" fill="var(--pencil)" />
              </svg>
              pārbaudes darbs
            </span>
            <span className="inline-flex items-center gap-1.5">
              <svg aria-hidden width="14" height="14">
                <circle cx="7" cy="7" r="4.5" fill="none" stroke="var(--pencil)" strokeWidth={2.5} />
              </svg>
              cits darbs
            </span>
          </>
        )}
      </figcaption>
    </figure>
  );
}
