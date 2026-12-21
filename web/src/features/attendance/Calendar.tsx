import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { addDays, isoDate, parseDate, plural, sameDay, startOfDay, startOfWeek, weekdayShort } from "../../lib/format";
import { FILL, REASON } from "./data";
import type { Absence, StudyPeriod } from "./types";

type Day = { date: Date; key: string; items: Absence[]; reason: Absence["reason"] | null };

const MONTH = new Intl.DateTimeFormat("lv-LV", { month: "long" });
const LONG = new Intl.DateTimeFormat("lv-LV", { weekday: "long", day: "numeric", month: "long" });

/** Unjustified wins (it needs action); otherwise the reason that covers most of the day's lessons. */
function dayReason(items: Absence[]): Absence["reason"] | null {
  if (!items.length) return null;
  if (items.some((a) => a.reason === "unjustified")) return "unjustified";
  const sick = items.filter((a) => a.reason === "sickness").length;
  return sick * 2 >= items.length ? "sickness" : "other";
}

/** How much of the day was missed, as the height of the band under the date; 5+ lessons is the whole day. */
const share = (n: number) => Math.max(0.2, Math.min(n, 5) / 5);

/**
 * The period as small month calendars of school days, each day with a band for the lessons missed on it.
 * Months wrap to the width, so nothing scrolls sideways. Shows the period up to today; weekends only get
 * a column when something was missed on one.
 */
export function Calendar({ period, absences, onDay }: { period: StudyPeriod; absences: Absence[]; onDay: (key: string) => void }) {
  const today = startOfDay(new Date());
  const from = startOfDay(parseDate(period.datePeriod.from));
  const toRaw = startOfDay(parseDate(period.datePeriod.to));
  const to = toRaw < today ? toRaw : today;

  const { months, cols } = useMemo(() => {
    const byDay = new Map<string, Absence[]>();
    for (const a of absences) {
      const k = isoDate(parseDate(a.date));
      byDay.set(k, [...(byDay.get(k) ?? []), a]);
    }
    const cols = absences.some((a) => [0, 6].includes(parseDate(a.date).getDay())) ? 7 : 5;
    const months: { key: string; name: string; offset: number; days: (Day | null)[] }[] = [];
    for (let date = from; date <= to; date = addDays(date, 1)) {
      const weekday = (date.getDay() + 6) % 7;
      if (weekday >= cols) continue;
      const key = isoDate(date);
      let m = months[months.length - 1];
      if (m?.key !== key.slice(0, 7)) {
        // Blank cells before the month's first school day.
        const first = new Date(date.getFullYear(), date.getMonth(), 1);
        while ((first.getDay() + 6) % 7 >= cols) first.setDate(first.getDate() + 1);
        const offset = (first.getDay() + 6) % 7;
        const name = MONTH.format(date);
        m = { key: key.slice(0, 7), name: name.charAt(0).toUpperCase() + name.slice(1), offset, days: [] };
        // School days of the month before the period starts stay empty.
        for (let d = first; d < date; d = addDays(d, 1)) if ((d.getDay() + 6) % 7 < cols) m.days.push(null);
        months.push(m);
      }
      const items = byDay.get(key) ?? [];
      m.days.push({ date, key, items, reason: dayReason(items) });
    }
    return { months, cols };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [absences, from.getTime(), to.getTime()]);

  const columns = { gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` };

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] items-start gap-x-5 gap-y-5">
      {months.map((m) => (
        <div key={m.key} className="max-w-72">
          <h3 className="mb-1.5 text-sm font-medium">{m.name}</h3>
          <div className="grid gap-[3px]" style={columns}>
            {Array.from({ length: cols }, (_, i) => (
              <span key={i} className="text-center text-[11px] text-muted-foreground" aria-hidden>
                {weekdayShort(addDays(startOfWeek(today), i))}
              </span>
            ))}
            {Array.from({ length: m.offset }, (_, i) => (
              <span key={`o${i}`} />
            ))}
            {m.days.map((d, i) => (d ? <Cell key={d.key} d={d} today={sameDay(d.date, today)} onDay={onDay} /> : <span key={i} />))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Cell({ d, today, onDay }: { d: Day; today: boolean; onDay: (key: string) => void }) {
  const date = LONG.format(d.date);
  const label = d.items.length ? `${date}: kavētas ${plural(d.items.length, "stunda", "stundas")}, ${REASON[d.reason!].short}` : `${date}: nav kavējumu`;
  const base = cn("relative flex h-9 justify-center overflow-hidden rounded-[4px] bg-muted pt-1 text-xs leading-none tabular-nums pointer-coarse:h-10", today && "outline-2 -outline-offset-2 outline-foreground/60");
  const n = d.date.getDate();
  if (!d.items.length)
    return (
      <span className={cn(base, "text-muted-foreground")} title={label} role="img" aria-label={label}>
        {n}
      </span>
    );
  return (
    <button type="button" className={cn(base, "font-bold outline-none hover:ring-2 hover:ring-foreground/40 focus-visible:ring-2 focus-visible:ring-ring")} title={label} aria-label={label} onClick={() => onDay(d.key)}>
      {n}
      <span className={cn("absolute inset-x-0 bottom-0", FILL[d.reason!])} style={{ height: `${share(d.items.length) * 50}%` }} />
    </button>
  );
}
