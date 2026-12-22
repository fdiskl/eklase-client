import { useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { said } from "../../lib/children";
import { fmtNum, num } from "../../lib/format";
import { gradeColor } from "../../ui/Grade";
import { placeOf, PERCENT_SCALE } from "./stats";

/** The parts of a test report this chart uses (grades/ and tests/ each type the report themselves). */
export interface ReportLike {
  chartItems: { value: string; isCurrentUser: boolean }[] | null;
  evaluationScaleItems: { evaluationValue: string; percent: string }[] | null;
  averageClassPointPercentage: string;
}

interface Bar {
  /** Bar height, 0–100. */
  h: number;
  /** What the student got, as shown ("8", "81,9%"). */
  label: string;
  /** Their 1–10 grade, when known. */
  grade: number | null;
  /** Their percentage, when known. */
  pct: number | null;
  color: string;
  mine: boolean;
  /** Sort key for places. */
  key: number;
}

const pctText = (p: number) => `${fmtNum(p, p % 1 ? 1 : 0)}%`;
const ptsText = (p: number, max: number) => (Math.round(p * max) / 100).toLocaleString("lv-LV", { maximumFractionDigits: 2 });

/**
 * Every classmate's result as its own bar, best first, yours solid and marked "tu".
 * For a 1–10 test with a report, bars are the students' percentages and the background shows where each grade begins,
 * so you see how close everyone was to the next grade. Otherwise the bars are the grades (or percentages) themselves.
 */
export function ClassChart({
  grades,
  mineIndex,
  average,
  percent,
  report,
  points,
  compact,
}: {
  grades: number[];
  mineIndex: number;
  average: number | null;
  percent: boolean;
  report?: ReportLike | null;
  /** Bars are percentages of this many points: label them in points. */
  points?: number;
  /** Shorter, for a chart inside a list. */
  compact?: boolean;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [numbers, setNumbers] = useState(false);

  // Grade thresholds: the test's own scale if it has one, the usual one otherwise (only used for percentages).
  const scale = (report?.evaluationScaleItems ?? [])
    .map((x) => [num(x.evaluationValue), num(x.percent)] as const)
    .filter((x): x is readonly [number, number] => x[0] != null && x[1] != null)
    .sort((a, b) => b[1] - a[1]);
  const thresholds = scale.length ? scale : PERCENT_SCALE;
  const gradeOf = (p: number) => thresholds.find(([, from]) => p >= from)?.[0] ?? 1;

  const fromReport = !!report?.chartItems?.length;
  let bars: Bar[];
  let avg: number | null;
  if (fromReport) {
    bars = report!.chartItems!.map((x) => {
      const p = num(x.value) ?? 0;
      const g = percent ? null : gradeOf(p);
      return { h: p, label: points ? `${ptsText(p, points)} p.` : pctText(p), grade: g, pct: p, color: gradeColor(g == null ? `${p}%` : String(g)), mine: x.isCurrentUser, key: p };
    });
    avg = num(report!.averageClassPointPercentage);
  } else if (percent) {
    bars = grades.map((p, i) => ({ h: p, label: pctText(p), grade: null, pct: p, color: gradeColor(`${p}%`), mine: i === mineIndex, key: p }));
    avg = average;
  } else {
    bars = grades.map((g, i) => ({ h: g * 10, label: fmtNum(g, g % 1 ? 1 : 0), grade: g, pct: null, color: gradeColor(String(Math.round(g))), mine: i === mineIndex, key: g }));
    avg = average == null ? null : average * 10;
  }
  if (!bars.length) return null;

  const keys = bars.map((b) => b.key);
  const mine = bars.findIndex((b) => b.mine);
  const i = active ?? (mine >= 0 ? mine : null);
  const myPlace = mine >= 0 ? placeOf(keys, keys[mine]) : null;
  const tied = mine >= 0 ? keys.filter((k) => k === keys[mine]).length : 0;
  const placeText = myPlace == null ? "" : `${myPlace}. vieta no ${bars.length}${tied > 1 ? ` (kopā ar ${tied - 1})` : ""}`;
  const bands = fromReport && !percent;
  const at = (h: number) => `${Math.min(100, Math.max(0, h))}%`;
  const avgText = avg == null ? "" : points ? `${ptsText(avg, points)} p.` : fromReport || percent ? pctText(Math.round(avg * 10) / 10) : fmtNum(avg / 10, 2);
  const describe = (b: Bar) =>
    points && b.pct != null ? `${ptsText(b.pct, points)} no ${points} punktiem (${pctText(Math.round(b.pct * 10) / 10)})` : b.grade != null && b.pct != null ? `${b.label}, atzīme ${b.grade}` : b.label;

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    setActive((a) => Math.min(bars.length - 1, Math.max(0, (a ?? Math.max(0, mine)) + (e.key === "ArrowRight" ? 1 : -1))));
  };

  return (
    <figure>
      <p role="status" className="min-h-5 text-sm text-muted-foreground tabular-nums">
        {i != null && (
          <>
            {i === mine ? `${said("Tev", "Bērnam")}, ${placeText}` : `${placeOf(keys, keys[i])}. vieta`}: <b className="font-semibold text-foreground">{describe(bars[i])}</b>
          </>
        )}
      </p>
      <div
        className={cn("relative mr-16 ml-7", compact ? "h-32" : "h-52", numbers ? "mt-12" : "mt-4")}
        tabIndex={0}
        role="group"
        aria-label={`Klases rezultāti, ${bars.length} skolēni, no labākā. ${mine >= 0 ? `${said("Tev", "Bērnam")} ${describe(bars[mine])}, ${placeText}. ` : ""}${avg != null ? `Klases vidējais ${avgText}. ` : ""}Ar bultiņām vari apskatīt katru.`}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
      >
        {bands
          ? thresholds.map(([g, from], k) => {
              const to = k === 0 ? 100 : thresholds[k - 1][1];
              return (
                <div key={g} aria-hidden className={cn("absolute inset-x-0 border-t border-dashed", k % 2 === 0 && "bg-muted/60")} style={{ bottom: at(from), height: `${to - from}%` }}>
                  <span className="absolute top-1/2 -left-7 w-5 -translate-y-1/2 text-right text-[10px] leading-none font-semibold tabular-nums" style={{ color: gradeColor(String(g)) }}>
                    {g}
                  </span>
                </div>
              );
            })
          : [0, 50, 100].map((t) => (
              <div key={t} aria-hidden className="absolute inset-x-0 border-t" style={{ bottom: at(t) }}>
                <span className="absolute -left-7 w-5 -translate-y-1/2 text-right text-[11px] text-muted-foreground tabular-nums">{percent ? `${t}` : t / 10}</span>
              </div>
            ))}
        <div aria-hidden className="absolute inset-0 flex items-end gap-0.5">
          {bars.map((b, j) => (
            <div key={j} className="flex h-full flex-1 items-end justify-center" onPointerEnter={() => setActive(j)} onPointerDown={() => setActive(j)}>
              <div
                className={cn("relative w-full max-w-6 rounded-t-[4px]", j === active && "brightness-90 dark:brightness-125")}
                style={{ height: at(b.h), background: b.mine ? b.color : `color-mix(in srgb, ${b.color} 40%, transparent)` }}
              >
                {numbers && (
                  <span
                    className={cn(
                      "absolute bottom-full left-1/2 mb-1 -translate-x-1/2 rotate-180 text-[11px] leading-none whitespace-nowrap tabular-nums [writing-mode:vertical-rl]",
                      b.mine ? "font-bold text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {b.label}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
        {avg != null && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-foreground" style={{ bottom: at(avg) }}>
            <span className="absolute left-full ml-1.5 -translate-y-1/2 text-xs leading-tight font-semibold whitespace-nowrap">
              klase
              <br />
              {avgText}
            </span>
          </div>
        )}
      </div>
      <div aria-hidden className="relative mr-16 ml-7 h-9">
        {mine >= 0 && (
          <span
            className="absolute top-0.5 -translate-x-1/2 text-center text-xs leading-tight font-semibold whitespace-nowrap tabular-nums"
            style={{ left: `clamp(1.5rem, ${((mine + 0.5) / bars.length) * 100}%, calc(100% - 1.5rem))` }}
          >
            {said("tu", "bērns")}
            <br />
            <span className="font-normal text-muted-foreground">
              {myPlace}./{bars.length}
            </span>
          </span>
        )}
      </div>
      <Button type="button" variant="outline" size="sm" aria-pressed={numbers} className="mt-1 w-fit pointer-coarse:h-11" onClick={() => setNumbers((x) => !x)}>
        {numbers ? "Slēpt skaitļus" : "Rādīt skaitļus"}
      </Button>
      {numbers && (
        <ol className="sr-only">
          {bars.map((b, j) => (
            <li key={j}>
              {placeOf(keys, b.key)}. vieta, {describe(b)}
              {b.mine && `, ${said("tu", "bērns")}`}
            </li>
          ))}
        </ol>
      )}
    </figure>
  );
}
