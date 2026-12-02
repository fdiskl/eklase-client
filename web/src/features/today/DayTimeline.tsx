import { cn } from "@/lib/utils";
import { parseDate, sameDay, time } from "../../lib/format";
import { useBells } from "../../lib/local";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Markers } from "../diary/Markers";
import { minOf, openRun, orderedLessons, runNumbers, runsOf, runState, runTimes, tintOf, toMin, type DueTask } from "../diary/plan";
import type { DiaryDay, OpenLesson, TestScheduleDay } from "../diary/types";

interface Props {
  day: DiaryDay;
  schedule?: TestScheduleDay[];
  due: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

/**
 * The school day laid out to scale from first to last bell, with a marker at the current time. Without a bell
 * schedule the scale is lesson numbers and there is no marker.
 */
export function DayTimeline({ day, schedule, due, onOpen, now }: Props) {
  useSubjectColors();
  const bells = useBells();
  const isToday = sameDay(parseDate(day.date), now);
  const runs = runsOf(orderedLessons(day));
  const times = runs.map((r) => runTimes(bells, r));
  const timed = times.every((t) => t != null);
  const numbered = runs.every((r) => r[0].lessonNumber != null);

  // Each run's extent on the scale: minutes, else lesson numbers, else plain order.
  const ext = runs.map((r, i): [number, number] => {
    const t = times[i];
    if (timed && t) return [toMin(t[0]), toMin(t[1])];
    const from = numbered ? r[0].lessonNumber! : runs.slice(0, i).reduce((n, x) => n + x.length, 0);
    return [from, from + r.length];
  });
  const from = Math.min(...ext.map((e) => e[0]));
  const to = Math.max(...ext.map((e) => e[1]));
  const pct = (x: number) => ((x - from) / (to - from)) * 100;
  const at = minOf(now);
  const marker = isToday && timed && at >= from && at <= to ? pct(at) : null;
  // Inside a lesson the block itself is filled up to now, so the line stops above its text.
  const inLesson = ext.some(([a, b]) => at >= a && at < b);
  const longGap = timed ? 30 : 1;

  return (
    <div className="relative pt-8">
      <div className="absolute inset-x-0 top-8 h-30 rounded-xl bg-muted" aria-hidden />
      <ol className="relative h-30">
        {runs.map((run, i) => {
          const o = openRun(run, day.date, schedule, due);
          const l = o.lesson;
          const state = isToday && timed ? runState(bells, run, now) : null;
          const room = l.roomNumber?.trim();
          const gap = i > 0 ? ext[i][0] - ext[i - 1][1] : 0;
          const clash = ext.findIndex((e) => e[0] < ext[i][1] && e[1] > ext[i][0]);
          const sharing = ext.filter((e) => e[0] < ext[i][1] && e[1] > ext[i][0]).length;
          return (
            <li key={i}>
              {gap >= longGap && (
                <span
                  aria-hidden
                  className="absolute inset-y-0 grid place-items-center text-sm text-muted-foreground"
                  style={{ left: `${pct(ext[i - 1][1])}%`, width: `${pct(ext[i][0]) - pct(ext[i - 1][1])}%` }}
                >
                  brīvs
                </span>
              )}
              <button
                type="button"
                className={cn("absolute flex flex-col overflow-hidden rounded-xl border-2 border-background px-2.5 py-2 text-left outline-offset-0", tintOf(state))}
                style={{
                  ...subjectStyle(l.classJournalName),
                  left: `${pct(ext[i][0])}%`,
                  width: `${pct(ext[i][1]) - pct(ext[i][0])}%`,
                  // Split groups at the same time share the height.
                  top: sharing > 1 ? `${((i - clash) / sharing) * 100}%` : 0,
                  height: `${100 / sharing}%`,
                }}
                onClick={() => onOpen(o)}
              >
                {state === "current" && <span aria-hidden className="absolute inset-y-0 left-0 bg-(--subj) opacity-25" style={{ width: `${((at - ext[i][0]) / (ext[i][1] - ext[i][0])) * 100}%` }} />}
                <span className={cn("relative line-clamp-3 text-[0.9375rem] leading-tight font-semibold wrap-anywhere", state === "past" && "text-muted-foreground")}>
                  <span className="visually-hidden">{runNumbers(run)} stunda, </span>
                  {l.classJournalName}
                </span>
                <span className="relative mt-auto flex items-end justify-between gap-1 text-sm text-muted-foreground tabular-nums">
                  <span className="truncate">
                    {room && <span className="visually-hidden">kabinets </span>}
                    {room}
                  </span>
                  <Markers subject={l.classJournalName} homework={o.homework?.length ?? 0} test={o.test} evaluations={l.evaluations ?? []} />
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div aria-hidden className="relative mt-1.5 h-5 text-sm text-muted-foreground tabular-nums">
        {ext.map(([a, b], i) =>
          times[i] && timed ? (
            <span key={i} className="absolute" style={{ left: `${pct(a)}%` }}>
              {times[i][0]}
            </span>
          ) : (
            <span key={i} className="absolute text-center" style={{ left: `${pct(a)}%`, width: `${pct(b) - pct(a)}%` }}>
              {runNumbers(runs[i])}
            </span>
          ),
        )}
      </div>
      {marker != null && (
        <div className={cn("pointer-events-none absolute top-0 w-0.5 -translate-x-1/2 bg-foreground", inLesson ? "h-8" : "h-38")} style={{ left: `${marker}%` }}>
          <span className={cn("absolute top-0 rounded-md bg-urgent px-2 py-0.5 text-sm font-bold text-urgent-foreground tabular-nums", marker < 4 ? "left-0" : marker > 96 ? "right-0" : "left-1/2 -translate-x-1/2")}>
            {time(now)}
          </span>
        </div>
      )}
    </div>
  );
}
