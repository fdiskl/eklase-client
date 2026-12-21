import { useLayoutEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import { addDays, isoDate, parseDate, plural, sameDay, startOfDay, startOfWeek, weekdayShort } from "../../lib/format";
import { FILL, REASON } from "./data";
import type { Absence, StudyPeriod } from "./types";

type Day = { date: Date; key: string; items: Absence[]; reason: Absence["reason"] | null };

const MONTH = new Intl.DateTimeFormat("lv-LV", { month: "short" });
const LONG = new Intl.DateTimeFormat("lv-LV", { weekday: "long", day: "numeric", month: "long" });

/** Unjustified wins (it needs action); otherwise the reason that covers most of the day's lessons. */
function dayReason(items: Absence[]): Absence["reason"] | null {
  if (!items.length) return null;
  if (items.some((a) => a.reason === "unjustified")) return "unjustified";
  const sick = items.filter((a) => a.reason === "sickness").length;
  return sick * 2 >= items.length ? "sickness" : "other";
}

const lastDay = (wk: (Day | null)[]) => [...wk].reverse().find(Boolean);

/** How much of the day was missed: the cell fills from the bottom, a whole day away (5+ lessons) fills it. */
const share = (n: number) => Math.max(0.25, Math.min(n, 5) / 5);

/**
 * The period as a grid of school days (weeks are columns, Monday on top), each day tinted by the lessons missed on it.
 * Shows the period up to today; weekends only get a row when something was missed on one.
 */
export function Calendar({ period, absences, onDay }: { period: StudyPeriod; absences: Absence[]; onDay: (key: string) => void }) {
  const today = startOfDay(new Date());
  const from = startOfDay(parseDate(period.datePeriod.from));
  const toRaw = startOfDay(parseDate(period.datePeriod.to));
  const to = toRaw < today ? toRaw : today;

  const { weeks, rows } = useMemo(() => {
    const byDay = new Map<string, Absence[]>();
    for (const a of absences) {
      const k = isoDate(parseDate(a.date));
      byDay.set(k, [...(byDay.get(k) ?? []), a]);
    }
    const weekend = absences.some((a) => [0, 6].includes(parseDate(a.date).getDay()));
    const rows = weekend ? 7 : 5;
    const weeks: (Day | null)[][] = [];
    for (let w = startOfWeek(from); w <= to; w = addDays(w, 7)) {
      weeks.push(
        Array.from({ length: rows }, (_, i) => {
          const date = addDays(w, i);
          if (date < from || date > to) return null;
          const key = isoDate(date);
          const items = byDay.get(key) ?? [];
          return { date, key, items, reason: dayReason(items) };
        }),
      );
    }
    return { weeks, rows };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [absences, from.getTime(), to.getTime()]);

  // Long periods scroll sideways on phones: start at the recent end.
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [weeks.length]);

  // A month's label goes over the first column that ends in it (GitHub style).
  const months = weeks.map((wk, i) => {
    const last = (i === 0 ? wk.find(Boolean) : lastDay(wk))?.date;
    const prev = i > 0 ? lastDay(weeks[i - 1])?.date : undefined;
    return last && (!prev || prev.getMonth() !== last.getMonth()) ? MONTH.format(last).replace(".", "") : null;
  });

  return (
    <div ref={scroller} className="-mx-1 overflow-x-auto overscroll-x-contain px-1 pb-1 [scrollbar-width:thin]">
      <div className="inline-grid grid-flow-col gap-[3px] [--cell:14px] min-[900px]:[--cell:18px] pointer-coarse:[--cell:20px]" style={{ gridTemplateRows: `auto repeat(${rows}, var(--cell))`, gridTemplateColumns: `auto repeat(${weeks.length}, var(--cell))` }}>
        <span />
        {Array.from({ length: rows }, (_, i) => (
          <span key={i} className="pr-1.5 text-[11px] leading-(--cell) text-muted-foreground">
            {i % 2 === 0 ? weekdayShort(addDays(startOfWeek(today), i)) : ""}
          </span>
        ))}
        {weeks.map((wk, i) => [
          <span key={`m${i}`} className="relative h-5 text-[11px] text-muted-foreground">
            {months[i] && <span className="absolute bottom-1 left-0 whitespace-nowrap">{months[i]}</span>}
          </span>,
          ...wk.map((d, j) => (d ? <Cell key={d.key} d={d} today={sameDay(d.date, today)} onDay={onDay} /> : <span key={`${i}-${j}`} />)),
        ])}
      </div>
    </div>
  );
}

function Cell({ d, today, onDay }: { d: Day; today: boolean; onDay: (key: string) => void }) {
  const date = LONG.format(d.date);
  const label = d.items.length ? `${date}: kavētas ${plural(d.items.length, "stunda", "stundas")}, ${REASON[d.reason!].short}` : `${date}: nav kavējumu`;
  const base = cn("relative size-(--cell) overflow-hidden rounded-[3px] bg-muted", today && "outline-2 -outline-offset-2 outline-foreground/60");
  if (!d.items.length) return <span className={base} title={label} role="img" aria-label={label} />;
  return (
    <button type="button" className={cn(base, "outline-none hover:ring-2 hover:ring-foreground/40 focus-visible:ring-2 focus-visible:ring-ring")} title={label} aria-label={label} onClick={() => onDay(d.key)}>
      <span className={cn("absolute inset-x-0 bottom-0", FILL[d.reason!])} style={{ height: `${share(d.items.length) * 100}%` }} />
    </button>
  );
}
