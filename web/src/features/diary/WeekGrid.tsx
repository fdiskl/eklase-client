import { StickyNote } from "lucide-react";
import { cn } from "@/lib/utils";
import { fullDate, parseDate, plural, sameDay } from "../../lib/format";
import { useBells } from "../../lib/local";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Mark } from "../../ui/Controls";
import { plainText, realLessons, topicText, weekdayAbbr } from "./data";
import { extrasCount } from "./DayExtras";
import { emptyText } from "./DayLessons";
import { Markers } from "./Markers";
import { duration, lessonState, minOf, openRun, orderedLessons, runNumbers, runsOf, runState, runTimes, tintOf, toMin, type DueTask } from "./plan";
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
}

/** Lesson numbers that appear in the week, as a contiguous range (gaps stay as blank rows), then rows for lessons without a number. */
function slotsOf(days: DiaryDay[]) {
  const nums = days.flatMap((d) => realLessons(d).map((l) => l.lessonNumber)).filter((n): n is number => n != null);
  const slots: (number | null)[] = [];
  if (nums.length) for (let n = Math.min(...nums); n <= Math.max(...nums); n++) slots.push(n);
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
 * Desktop timetable that fills the height it's given: days as columns, lesson numbers as equal rows, double lessons as
 * one taller block. Rows never get shorter than is readable, so a very low window scrolls instead.
 */
export function WeekGrid({ days, schedule, due, onOpen, onNotes, now }: Props) {
  useSubjectColors();
  const bells = useBells();
  const slots = slotsOf(days);
  if (!slots.length) return null;
  const firstUnnumbered = slots.indexOf(null);
  const showsToday = days.some((d) => sameDay(parseDate(d.date), now));

  return (
    <div
      className="grid h-full gap-x-1.5"
      style={{ gridTemplateColumns: `4rem repeat(${days.length}, minmax(0, 1fr))`, gridTemplateRows: `auto repeat(${slots.length}, minmax(3.5rem, 1fr))` }}
    >
      <div aria-hidden className="row-span-full row-start-1 grid grid-rows-subgrid">
        <span />
        {slots.map((n, r) => {
          const on = showsToday && lessonState(bells, n ?? undefined, now) === "current";
          return (
            <span key={r} className="flex flex-col items-end justify-start border-t pt-1 pr-2 leading-tight tabular-nums">
              <span className={cn("text-base leading-tight font-bold", on && "rounded-sm bg-urgent px-1.5 text-urgent-foreground")}>{n != null ? `${n}.` : "–"}</span>
              {n != null && bells[n] && (
                <span className="text-right text-[0.8125rem] leading-[1.2] text-muted-foreground">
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
        const runs = runsOf(orderedLessons(d));
        const lanes = lanesOf(runs);
        const notes = extrasCount(d);
        return (
          <section
            key={d.date}
            aria-label={`${fullDate(date)}${today ? ", šodien" : ""}`}
            className={cn("row-span-full row-start-1 grid grid-rows-subgrid rounded-xl", today && "bg-(--hl-soft)")}
            style={{ gridColumn: i + 2 }}
          >
            <header className="flex items-center justify-center gap-2 pt-1.5 pb-2">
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
                    <Block run={run} day={d} today={today} schedule={schedule} due={due} onOpen={onOpen} now={now} />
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

interface BlockProps {
  run: Lesson[];
  day: DiaryDay;
  today: boolean;
  schedule?: TestScheduleDay[];
  due: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

/** One lesson (or double). Short blocks put the room beside the subject; tall ones also show what it's about. */
function Block({ run, day, today, schedule, due, onOpen, now }: BlockProps) {
  const bells = useBells();
  const o = openRun(run, day.date, schedule, due);
  const l = o.lesson;
  const room = l.roomNumber?.trim();
  const times = runTimes(bells, run);
  const state = today ? runState(bells, run, now) : null;
  const test = o.test && plainText(o.scheduled?.description.text ?? l.scheduledTests?.[0]?.description?.text);
  const homework = plainText(o.homework?.[0]?.task?.text);
  const detail = test || homework || topicText(l);
  return (
    <button
      type="button"
      style={subjectStyle(l.classJournalName)}
      className={cn("block size-full overflow-hidden rounded-lg text-left [container-type:size]", tintOf(state))}
      onClick={() => onOpen(o)}
    >
      <span className="flex h-full flex-col px-3 py-2 [@container_(max-height:76px)]:flex-row [@container_(max-height:76px)]:justify-between [@container_(max-height:76px)]:gap-2 [@container_(max-height:76px)]:py-1.5">
        <span className={cn("line-clamp-2 min-w-0 shrink-0 text-base leading-tight font-semibold wrap-anywhere [@container_(max-height:76px)]:shrink", state === "past" && "text-muted-foreground")}>
          <span className="visually-hidden">{runNumbers(run)} stunda, </span>
          {l.classJournalName}
        </span>
        <span className="flex min-h-6 items-center justify-between gap-2 text-[0.9375rem] text-muted-foreground tabular-nums [@container_(max-height:76px)]:shrink-0 [@container_(max-height:76px)]:flex-col [@container_(max-height:76px)]:items-end [@container_(max-height:76px)]:gap-0">
          <span>
            {room && <span className="[@container_(max-height:76px)]:hidden">kab. </span>}
            {room}
            {room && l.isOnlyForCurrentWeek && ", "}
            {l.isOnlyForCurrentWeek && "izmaiņa"}
          </span>
          <Markers subject={l.classJournalName} homework={o.homework?.length ?? 0} test={o.test} evaluations={l.evaluations ?? []} />
        </span>
        {state === "current" && times ? (
          <span className="mt-0.5 text-sm [@container_(max-height:76px)]:hidden">
            <Mark>Tagad, vēl {duration(toMin(times[1]) - minOf(now))}</Mark>
          </span>
        ) : (
          detail && <span className="mt-1 hidden text-sm leading-snug text-muted-foreground [@container_(min-height:128px)]:line-clamp-2">{detail}</span>
        )}
      </span>
    </button>
  );
}
