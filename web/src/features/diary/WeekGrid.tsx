import { StickyNote } from "lucide-react";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { cn } from "@/lib/utils";
import { fullDate, parseDate, plural, sameDay } from "../../lib/format";
import { useBells } from "../../lib/local";
import { useSubjectColors } from "../../lib/subjects";
import { realLessons, weekdayAbbr } from "./data";
import { extrasCount } from "./DayExtras";
import { emptyText } from "./DayLessons";
import { LessonCard } from "./LessonCard";
import { lessonState, openRun, orderedLessons, runState, runTimes, singles, type DueTask } from "./plan";
import type { DiaryDay, Lesson, OpenLesson, TestScheduleDay } from "./types";

interface Props {
  /** Days to show as columns (already filtered to Mon–Fri plus weekend days with content). */
  days: DiaryDay[];
  schedule?: TestScheduleDay[];
  due: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  /** Show a day's notes and behaviour entries. */
  onNotes: (d: DiaryDay) => void;
  now: Date;
  /** Squeeze the week into the window: equal rows, cards cut to a line or two each. */
  compact?: boolean;
}

/** Lesson numbers from the 1st (or an earlier 0th) to the last in the week (free periods stay as blank rows), then rows for lessons without a number. */
function slotsOf(days: DiaryDay[]) {
  const nums = days.flatMap((d) => realLessons(d).map((l) => l.lessonNumber)).filter((n): n is number => n != null);
  const slots: (number | null)[] = [];
  if (nums.length) for (let n = Math.min(1, ...nums); n <= Math.max(...nums); n++) slots.push(n);
  const unnumbered = Math.max(0, ...days.map((d) => realLessons(d).filter((l) => l.lessonNumber == null).length));
  for (let i = 0; i < unnumbered; i++) slots.push(null);
  return slots;
}

/** Runs that share a slot (split groups) sit side by side: lane index and how many lanes. */
function lanesOf(runs: Lesson[][]) {
  const span = (r: Lesson[]) => [r[0].lessonNumber ?? Infinity, r[r.length - 1].lessonNumber ?? Infinity];
  return runs.map((r, i) => {
    const [a, b] = span(r);
    const same = runs.map((x, j) => ({ j, s: span(x) })).filter(({ j, s }) => j === i || (a !== Infinity && s[0] <= b && s[1] >= a));
    return { lane: same.findIndex((x) => x.j === i), lanes: same.length };
  });
}

/**
 * Desktop timetable: days as columns, lesson numbers as rows with their bell times. Every lesson is its own block
 * (two periods of the same subject are two blocks) with its topic, homework and test written out in full, so a row is
 * as tall as its longest lesson and the page scrolls. `compact` instead fits the week to the window.
 */
export function WeekGrid({ days, schedule, due, onOpen, onNotes, now, compact }: Props) {
  useSubjectColors();
  const bells = useBells();
  const ref = useRef<HTMLDivElement>(null);
  const top = useDocTop(ref, compact);
  const slots = slotsOf(days);
  if (!slots.length) return null;
  const firstUnnumbered = slots.indexOf(null);
  const showsToday = days.some((d) => sameDay(parseDate(d.date), now));

  return (
    <div
      ref={ref}
      className="grid gap-x-1.5"
      style={{
        gridTemplateColumns: `4rem repeat(${days.length}, minmax(0, 1fr))`,
        gridTemplateRows: `auto repeat(${slots.length}, ${compact ? "minmax(0, 1fr)" : "minmax(4.5rem, auto)"})`,
        // Down to 1rem above the window's bottom edge (eating most of the page's 4rem bottom padding so nothing scrolls),
        // but never so short that a row can't show the subject.
        ...(compact && { height: `calc(100dvh - ${top}px - 1rem)`, minHeight: `calc(3rem + ${slots.length} * 3.25rem)`, marginBottom: "-3rem" }),
      }}
    >
      <div aria-hidden className="row-span-full row-start-1 grid grid-rows-subgrid">
        <span />
        {slots.map((n, r) => {
          const on = showsToday && lessonState(bells, n ?? undefined, now) === "current";
          return (
            <span key={r} className={cn("flex flex-col items-end justify-start overflow-hidden border-t pr-2 leading-tight tabular-nums", compact ? "pt-1" : "pt-2")}>
              <span className={cn("text-base leading-tight font-bold", on && "rounded-sm bg-urgent px-1.5 text-urgent-foreground")}>{n != null ? `${n}.` : "–"}</span>
              {n != null && bells[n] && (
                <span className="mt-0.5 text-right text-[0.8125rem] leading-[1.25] text-muted-foreground">
                  {bells[n][0]}
                  <br />
                  {bells[n][1]}
                </span>
              )}
            </span>
          );
        })}
      </div>

      {days.map((d, i) => {
        const date = parseDate(d.date);
        const today = sameDay(date, now);
        const runs = singles(orderedLessons(d));
        const lanes = lanesOf(runs);
        const notes = extrasCount(d);
        return (
          <section
            key={d.date}
            aria-label={`${fullDate(date)}${today ? ", šodien" : ""}`}
            className={cn("row-span-full row-start-1 grid grid-rows-subgrid rounded-xl", today && "bg-(--hl-soft)")}
            style={{ gridColumn: i + 2 }}
          >
            <header
              className={cn("sticky top-0 z-10 flex items-center justify-center gap-2 rounded-t-xl pt-1.5 pb-2", today ? "bg-[linear-gradient(var(--hl-soft),var(--hl-soft)),linear-gradient(var(--paper),var(--paper))]" : "bg-background")}
            >
              <h2 className={cn("text-[1.0625rem] font-semibold", !today && "text-muted-foreground")}>
                <span className="mr-2">{weekdayAbbr(date)}</span>
                <span className={cn("inline-grid h-8 min-w-8 place-items-center rounded-full font-bold tabular-nums", today ? "bg-urgent text-urgent-foreground" : "text-foreground")}>{date.getDate()}</span>
              </h2>
              {notes > 0 && (
                <button
                  type="button"
                  className="flex h-8 items-center gap-1 rounded-md px-2 text-sm font-semibold text-primary hover:bg-accent"
                  onClick={() => onNotes(d)}
                  aria-label={`${fullDate(date)}: ${plural(notes, "piezīme", "piezīmes")}`}
                >
                  <StickyNote aria-hidden size={16} />
                  {notes}
                </button>
              )}
            </header>
            {/* The ruled lines of the page, under the blocks. */}
            {slots.map((_, r) => (
              <span key={r} aria-hidden className="col-start-1 border-t" style={{ gridRow: r + 2 }} />
            ))}
            {runs.length ? (
              runs.map((run, j) => {
                const n = run[0].lessonNumber;
                const before = runs.slice(0, j).filter((r) => r[0].lessonNumber == null).length;
                const slot = n != null ? slots.indexOf(n) : firstUnnumbered + before;
                return (
                  <div
                    key={j}
                    className="col-start-1 min-h-0 p-[3px]"
                    style={{
                      gridRow: `${slot + 2} / span ${run.length}`,
                      ...(lanes[j].lanes > 1 && { width: `${100 / lanes[j].lanes}%`, marginLeft: `${(100 / lanes[j].lanes) * lanes[j].lane}%` }),
                    }}
                  >
                    <LessonCard
                      o={openRun(run, d.date, schedule, due)}
                      times={runTimes(bells, run)}
                      state={today ? runState(bells, run, now) : null}
                      onOpen={onOpen}
                      now={now}
                      compact={compact}
                      className={compact ? "h-full px-2.5 py-1.5" : "h-full px-3 py-2.5"}
                    />
                  </div>
                );
              })
            ) : (
              <p className="col-start-1 grid place-items-center p-4 text-center text-muted-foreground" style={{ gridRow: `2 / -1` }}>
                <span className="rounded-md bg-background px-2 py-1">{emptyText(d)}</span>
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** The element's distance from the top of the document (not the viewport), kept up to date on resize. */
function useDocTop(ref: RefObject<HTMLElement | null>, on?: boolean) {
  const [top, setTop] = useState(0);
  useLayoutEffect(() => {
    if (!on) return;
    const measure = () => ref.current && setTop(Math.round(ref.current.getBoundingClientRect().top + window.scrollY));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [ref, on]);
  return top;
}
