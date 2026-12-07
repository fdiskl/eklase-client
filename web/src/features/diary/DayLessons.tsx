import { cn } from "@/lib/utils";
import { parseDate, sameDay } from "../../lib/format";
import { useBells } from "../../lib/local";
import { useSubjectColors } from "../../lib/subjects";
import { lessonsOf } from "./data";
import { LessonCard } from "./LessonCard";
import { lessonState, openRun, orderedLessons, runState, runTimes, singles, withGaps, type DueTask } from "./plan";
import type { DiaryDay, OpenLesson, TestScheduleDay } from "./types";

interface Props {
  day: DiaryDay;
  schedule?: TestScheduleDay[];
  /** Homework by the lesson it's due for (from homeworkByDue). */
  due?: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
  /** Leave free periods between lessons as blank slots. */
  gaps?: boolean;
}

/** A day from top to bottom: number and times on the left, every lesson written out in full, the one on now outlined. */
export function DayLessons({ day, schedule, due, onOpen, now, gaps }: Props) {
  useSubjectColors();
  const bells = useBells();
  const isToday = sameDay(parseDate(day.date), now);
  const lessons = orderedLessons(day);
  if (!lessons.length) return <p className="py-10 text-center text-muted-foreground">{emptyText(day)}</p>;

  return (
    <ol className="grid gap-2">
      {(gaps ? withGaps(singles(lessons)) : singles(lessons)).map((run, i) => {
        if (typeof run === "number") {
          const times = bells[run];
          return (
            <li key={`gap-${run}`} className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-3">
              <span className="pt-3 leading-tight tabular-nums text-muted-foreground">
                <span className="block text-lg font-bold">
                  {run}.<span className="visually-hidden"> stunda, brīva</span>
                </span>
                {times && (
                  <span className="mt-0.5 block text-sm">
                    {times[0]}
                    <br />
                    {times[1]}
                  </span>
                )}
              </span>
              <span aria-hidden className={cn("min-h-16 rounded-xl border border-dashed", isToday && lessonState(bells, run, now) === "current" && "border-foreground")} />
            </li>
          );
        }
        const state = isToday ? runState(bells, run, now) : null;
        const times = runTimes(bells, run);
        const o = openRun(run, day.date, schedule, due);
        const n = run[0].lessonNumber;
        return (
          <li key={`${n ?? "x"}-${i}`} className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-3">
            <span className="pt-3 leading-tight tabular-nums">
              <span className={cn("block text-lg font-bold", state === "past" && "text-muted-foreground")}>
                {n != null ? `${n}.` : "–"}
                <span className="visually-hidden"> stunda</span>
              </span>
              {times && (
                <span className="mt-0.5 block text-sm text-muted-foreground">
                  {times[0]}
                  <br />
                  {times[1]}
                </span>
              )}
            </span>
            <LessonCard o={o} times={times} state={state} onOpen={onOpen} now={now} className="min-h-16" />
          </li>
        );
      })}
    </ol>
  );
}

/** Why a day has no lessons. A day whose every slot is "--" is a holiday (e.g. 18 November). */
export const emptyText = (day: DiaryDay) =>
  day.isEmptyDay || lessonsOf(day).length ? "Brīvdiena, stundu nav." : "Šai dienai stundas nav ierakstītas.";
