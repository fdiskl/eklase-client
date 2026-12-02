import { cn } from "@/lib/utils";
import { parseDate, sameDay } from "../../lib/format";
import { useBells } from "../../lib/local";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Mark } from "../../ui/Controls";
import { lessonsOf } from "./data";
import { Markers } from "./Markers";
import { duration, minOf, openRun, orderedLessons, runNumbers, runsOf, runState, runTimes, tintOf, toMin, type DueTask } from "./plan";
import type { DiaryDay, OpenLesson, TestScheduleDay } from "./types";

interface Props {
  day: DiaryDay;
  schedule?: TestScheduleDay[];
  /** Homework by the lesson it's due for (from homeworkByDue). */
  due?: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
  /** Leave out lessons that are over (needs a bell schedule). */
  hidePast?: boolean;
}

/** A day from top to bottom: times on the left, lessons as blocks, the one on now outlined. */
export function DayLessons({ day, schedule, due, onOpen, now, hidePast }: Props) {
  useSubjectColors();
  const bells = useBells();
  const isToday = sameDay(parseDate(day.date), now);
  const lessons = orderedLessons(day);
  if (!lessons.length) return <p className="py-10 text-center text-muted-foreground">{emptyText(day)}</p>;

  const runs = runsOf(lessons).map((run) => ({ run, state: isToday ? runState(bells, run, now) : null, times: runTimes(bells, run) }));
  return (
    <ol className="grid gap-2">
      {runs.map(({ run, state, times }, i) => {
        if (hidePast && state === "past") return null;
        const o = openRun(run, day.date, schedule, due);
        const l = o.lesson;
        const room = l.roomNumber?.trim();
        const meta = [room && `kab. ${room}`, times && `${runNumbers(run)} stunda`, l.isOnlyForCurrentWeek && "izmaiņa"].filter(Boolean).join(", ");
        return (
          <li key={`${l.lessonNumber ?? "x"}-${i}`} className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-3">
            <span className="pt-3 leading-tight tabular-nums">
              {times ? (
                <>
                  <span className={cn("block font-semibold", state === "past" && "text-muted-foreground")}>{times[0]}</span>
                  <span className="block text-sm text-muted-foreground">{times[1]}</span>
                </>
              ) : (
                <span className="block text-lg font-semibold text-muted-foreground">
                  {runNumbers(run)}
                  <span className="visually-hidden"> stunda</span>
                </span>
              )}
            </span>
            <button
              type="button"
              style={subjectStyle(l.classJournalName)}
              className={cn("flex min-h-16 items-center gap-3 rounded-xl px-4 py-3 text-left", run.length > 1 && "min-h-22", tintOf(state))}
              onClick={() => onOpen(o)}
            >
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className={cn("line-clamp-2 text-[1.0625rem] leading-snug font-semibold wrap-anywhere", state === "past" && "text-muted-foreground")}>{l.classJournalName}</span>
                {meta && <span className="text-sm text-muted-foreground">{meta}</span>}
                {state === "current" && times && (
                  <span className="mt-1 text-sm">
                    <Mark>Tagad, vēl {duration(toMin(times[1]) - minOf(now))}</Mark>
                  </span>
                )}
                {state === "past" && <span className="visually-hidden">, beigusies</span>}
              </span>
              <Markers subject={l.classJournalName} homework={o.homework?.length ?? 0} test={o.test} evaluations={l.evaluations ?? []} />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Why a day has no lessons. A day whose every slot is "--" is a holiday (e.g. 18 November). */
export const emptyText = (day: DiaryDay) =>
  day.isEmptyDay || lessonsOf(day).length ? "Brīvdiena, stundu nav." : "Šai dienai stundas nav ierakstītas.";
