import { cn } from "@/lib/utils";
import { parseDate, sameDay } from "../../lib/format";
import { useBells, useHomeworkDone } from "../../lib/local";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Mark } from "../../ui/Controls";
import { Markers } from "../diary/Markers";
import { dayTitle, dueKey, duration, minOf, openRun, orderedLessons, runState, runTimes, singles, tintOf, toMin, type DueTask, type LessonState } from "../diary/plan";
import type { DiaryDay, Lesson, OpenLesson, TestScheduleDay } from "../diary/types";

interface Props {
  day: DiaryDay;
  schedule?: TestScheduleDay[];
  due: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

/**
 * The answer to "where do I go now?" at the top of Today: the lesson on now and the next one, or, between days,
 * the first lesson of the next school day. Room, time and a test or homework due for it, without scrolling.
 */
export function NowNext({ day, schedule, due, onOpen, now }: Props) {
  useSubjectColors();
  const bells = useBells();
  const { isDone } = useHomeworkDone();
  const runs = singles(orderedLessons(day));
  const isToday = sameDay(parseDate(day.date), now);

  const slots: { run: Lesson[]; label: string; state: LessonState | null; when?: string; urgent?: boolean }[] = [];
  if (isToday) {
    const states = runs.map((r) => runState(bells, r, now));
    const ci = states.indexOf("current");
    const ni = states.findIndex((s, i) => i > ci && s === "upcoming");
    if (ci >= 0) {
      const t = runTimes(bells, runs[ci]);
      slots.push({ run: runs[ci], label: "Tagad", state: "current", when: t ? `vēl ${duration(toMin(t[1]) - minOf(now))}` : undefined, urgent: true });
    }
    if (ni >= 0) {
      const t = runTimes(bells, runs[ni]);
      const wait = t ? toMin(t[0]) - minOf(now) : null;
      slots.push({ run: runs[ni], label: ci >= 0 ? "Pēc tam" : "Nākamā", state: "upcoming", when: wait != null && wait > 0 ? `pēc ${duration(wait)}` : undefined });
    }
  } else if (runs.length) {
    slots.push({ run: runs[0], label: dayTitle(day.date, now), state: null });
  }
  if (!slots.length) return null;

  return (
    <section aria-label="Stundas tagad" className="mb-10 grid max-w-2xl min-[900px]:hidden grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2">
      {slots.map(({ run, label, state, when, urgent }) => {
        const o = openRun(run, day.date, schedule, due);
        const l = o.lesson;
        const times = runTimes(bells, run);
        const room = l.roomNumber?.trim();
        // Homework to hand in at this lesson that isn't ticked off yet.
        const homework = run.flatMap((x) => due.get(dueKey(day.date, x.lessonNumber)) ?? []).filter((x) => !isDone(x.task.id)).length;
        const meta = [l.lessonNumber != null && `${l.lessonNumber}. stunda`, times && (state === "current" ? `līdz ${times[1]}` : times[0]), room && `kab. ${room}`].filter(Boolean).join(", ");
        return (
          <button key={label} type="button" style={subjectStyle(l.classJournalName)} className={cn("grid content-start gap-1 rounded-xl px-3.5 py-3 text-left", tintOf(state === "current" ? "current" : "upcoming"))} onClick={() => onOpen(o)}>
            <span className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold text-muted-foreground">{label}</span>
              {when && (urgent ? <Mark>{when}</Mark> : <span className="text-muted-foreground tabular-nums">{when}</span>)}
            </span>
            <span className="flex items-start gap-2">
              <span className="line-clamp-2 min-w-0 flex-1 text-[1.0625rem] leading-snug font-semibold wrap-anywhere">{l.classJournalName}</span>
              <Markers subject={l.classJournalName} homework={homework} test={o.test} evaluations={[]} />
            </span>
            {meta && <span className="text-sm text-muted-foreground tabular-nums">{meta}</span>}
          </button>
        );
      })}
    </section>
  );
}
