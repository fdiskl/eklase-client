import { said } from "../../lib/children";
import { useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Comparison } from "./data";
import { fmtAvg } from "./format";
import { bounds, placeOf, type Scored } from "./stats";

/** Every classmate's average as an anonymous bar, best first; yours in the accent colour, the class average as a line. */
export function RankBars({ c, scale }: { c: Comparison; scale: Scored }) {
  const [active, setActive] = useState<number | null>(null);
  const [numbers, setNumbers] = useState(false);
  const values = c.values ?? [];
  if (!values.length || c.mine == null) return null;
  const { max } = bounds(scale);
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  const ticks = [0, max / 2, max];
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    setActive((a) => Math.min(values.length - 1, Math.max(0, (a ?? c.mine!) + (e.key === "ArrowRight" ? 1 : -1))));
  };
  const i = active ?? c.mine;
  const unit = scale === "percent" ? "%" : "";

  return (
    <figure>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="text-lg font-semibold">
          {c.place}. vieta no {values.length}
        </p>
        <p role="status" className="text-sm text-muted-foreground tabular-nums">
          {i === c.mine ? said("Tava vidējā", "Bērna vidējā") : `${placeOf(values, values[i])}. vieta`} <b className="font-semibold text-foreground">{fmtAvg(values[i], scale)}</b>
        </p>
      </div>
      <div
        className={cn("relative mr-24 ml-9 h-44 rounded-sm max-sm:mr-0", numbers ? "mt-12" : "mt-4")}
        tabIndex={0}
        role="group"
        aria-label={`Klases vidējie, ${values.length} skolēni. ${said("Tu esi", "Bērns ir")} ${c.place}. vietā ar ${fmtAvg(values[c.mine], scale)}, klases vidējā ${fmtAvg(c.klass, scale)}. Ar bultiņām vari apskatīt katru.`}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
      >
        {ticks.map((t) => (
          <div key={t} aria-hidden className="absolute inset-x-0 border-t" style={{ bottom: pct(t) }}>
            <span className="absolute -left-9 w-7 -translate-y-1/2 text-right text-[11px] text-muted-foreground tabular-nums">
              {t}
              {unit}
            </span>
          </div>
        ))}
        <div aria-hidden className="absolute inset-0 flex items-end gap-0.5">
          {values.map((v, j) => (
            <div key={j} className="flex h-full flex-1 items-end justify-center" onPointerEnter={() => setActive(j)} onPointerDown={() => setActive(j)}>
              <div
                className={cn("relative w-full max-w-6 rounded-t-[4px]", j === c.mine ? "bg-primary" : "bg-(--rule-strong)", j === active && "brightness-90 dark:brightness-125")}
                style={{ height: pct(v) }}
              >
                {numbers && (
                  <span
                    className={cn(
                      "absolute bottom-full left-1/2 mb-1 -translate-x-1/2 rotate-180 text-[11px] leading-none whitespace-nowrap tabular-nums [writing-mode:vertical-rl]",
                      j === c.mine ? "font-bold text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {fmtAvg(v, scale)}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-foreground sm:-right-2" style={{ bottom: pct(c.klass) }}>
          <span className="absolute left-full ml-2 -translate-y-1/2 text-xs font-semibold whitespace-nowrap max-sm:right-0 max-sm:left-auto max-sm:ml-0 max-sm:-translate-y-[130%]">klase {fmtAvg(c.klass, scale)}</span>
        </div>
      </div>
      <div aria-hidden className="relative mr-24 ml-9 h-6 max-sm:mr-0">
        <span className="absolute top-1 -translate-x-1/2 text-xs font-semibold" style={{ left: `${((c.mine + 0.5) / values.length) * 100}%` }}>
          {said("tu", "bērns")}
        </span>
      </div>
      <figcaption className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-primary" />
          {said("tava vidējā", "bērna vidējā")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-(--rule-strong)" />
          klasesbiedri (bez vārdiem)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="w-4 border-t-2 border-dashed border-foreground" />
          klases vidējā
        </span>
      </figcaption>
      <Button type="button" variant="outline" size="sm" aria-pressed={numbers} className="mt-2 w-fit pointer-coarse:h-11" onClick={() => setNumbers((x) => !x)}>
        {numbers ? "Slēpt skaitļus" : "Rādīt skaitļus"}
      </Button>
      {numbers && (
        <ol className="sr-only">
          {values.map((v, j) => (
            <li key={j}>
              {placeOf(values, v)}. vieta, {fmtAvg(v, scale)}
              {j === c.mine && `, ${said("tu", "bērns")}`}
            </li>
          ))}
        </ol>
      )}
    </figure>
  );
}
