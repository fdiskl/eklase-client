import { useState, type ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { addDays, isoDate, sameDay, startOfWeek } from "../../lib/format";
import { Button, Chevron } from "../../ui/Controls";

const WEEKDAYS = ["Pr", "Ot", "Tr", "Ce", "Pk", "Se", "Sv"];
const monthName = (d: Date) => {
  const s = new Intl.DateTimeFormat("lv-LV", { month: "long", year: "numeric" }).format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Monday-first rows of weeks covering the month of `month`. */
function monthWeeks(month: Date): Date[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const weeks: Date[] = [];
  for (let m = startOfWeek(first); m <= last; m = addDays(m, 7)) weeks.push(m);
  return weeks;
}

interface Props {
  /** Monday of the shown week. */
  monday: Date;
  now: Date;
  onPick: (monday: Date) => void;
  /** The range label, rendered as the trigger. */
  children: ReactNode;
  className?: string;
}

/** Click the week range to open a month calendar; clicking any day jumps to that week. */
export function WeekPicker({ monday, now, onPick, children, className }: Props) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => new Date(monday.getFullYear(), monday.getMonth(), 1));
  const [hover, setHover] = useState<string | null>(null);
  const thisMonday = startOfWeek(now);

  const onOpenChange = (o: boolean) => {
    if (o) setMonth(new Date(monday.getFullYear(), monday.getMonth(), 1));
    setHover(null);
    setOpen(o);
  };
  const shiftMonth = (by: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + by, 1));
  const pick = (m: Date) => {
    setOpen(false);
    if (!sameDay(m, monday)) onPick(m);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Izvēlēties nedēļu"
          className={cn("min-h-11 rounded-lg px-2 hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary aria-expanded:bg-muted", className)}
        >
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" collisionPadding={12} className="w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl p-3">
        <div className="mb-2 flex items-center justify-between">
          <Button variant="icon" className="size-10 pointer-coarse:size-11" aria-label="Iepriekšējais mēnesis" onClick={() => shiftMonth(-1)}>
            <Chevron dir="left" />
          </Button>
          <span className="font-semibold" aria-live="polite">
            {monthName(month)}
          </span>
          <Button variant="icon" className="size-10 pointer-coarse:size-11" aria-label="Nākamais mēnesis" onClick={() => shiftMonth(1)}>
            <Chevron />
          </Button>
        </div>
        <div className="grid grid-cols-7 pb-1 text-center text-xs font-semibold text-muted-foreground" aria-hidden>
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="grid gap-0.5" role="listbox" aria-label="Nedēļas" onMouseLeave={() => setHover(null)}>
          {monthWeeks(month).map((m) => {
            const key = isoDate(m);
            const selected = sameDay(m, monday);
            const current = sameDay(m, thisMonday);
            return (
              <button
                key={key}
                type="button"
                role="option"
                aria-selected={selected}
                aria-label={`${m.getDate()}.${m.getMonth() + 1}. – ${addDays(m, 6).getDate()}.${addDays(m, 6).getMonth() + 1}.${current ? ", šī nedēļa" : ""}`}
                className={cn(
                  "grid grid-cols-7 rounded-lg text-center tabular-nums focus-visible:outline-2 focus-visible:outline-primary",
                  selected ? "bg-primary text-primary-foreground" : hover === key ? "bg-accent" : current && "bg-muted",
                )}
                onMouseEnter={() => setHover(key)}
                onClick={() => pick(m)}
              >
                {Array.from({ length: 7 }, (_, i) => {
                  const day = addDays(m, i);
                  const outside = day.getMonth() !== month.getMonth();
                  const today = sameDay(day, now);
                  return (
                    <span key={i} className="grid h-10 place-items-center pointer-coarse:h-11">
                      <span
                        className={cn(
                          "grid size-8 place-items-center rounded-full text-sm",
                          outside && !selected && "text-muted-foreground",
                          i >= 5 && !selected && "text-muted-foreground",
                          today && "bg-urgent font-bold text-urgent-foreground",
                        )}
                      >
                        {day.getDate()}
                      </span>
                    </span>
                  );
                })}
              </button>
            );
          })}
        </div>
        {!sameDay(monday, thisMonday) && (
          <Button className="mt-2 h-10 w-full pointer-coarse:h-11" onClick={() => pick(thisMonday)}>
            Šī nedēļa
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
