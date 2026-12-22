import { cn } from "@/lib/utils";
import { parseDate, sameDay } from "../../lib/format";
import { useBells, useHomeworkDone } from "../../lib/local";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { SubjectDot, SubjectIcon } from "../../ui/Card";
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
  /** cards: two tiles; compact: one line each; big: the lesson on now large, with a bar through it. */
  variant?: "cards" | "compact" | "big";
}

/**
 * The answer to "where do I go now?" at the top of Today: the lesson on now and the next one, or, between days,
 * the first lesson of the next school day. Room, time and a test or homework due for it, without scrolling.
 */
export function NowNext({ day, schedule, due, onOpen, now, variant = "cards" }: Props) {
  useSubjectColors();
  const bells = useBells();
  const { isDone } = useHomeworkDone();
  const runs = singles(orderedLessons(day));
  const isToday = sameDay(parseDate(day.date), now);

  const slots: { run: Lesson[]; label: string; state: LessonState | null; when?: string; urgent?: boolean; progress?: number }[] = [];
  if (isToday) {
    const states = runs.map((r) => runState(bells, r, now));
    const ci = states.indexOf("current");
    const ni = states.findIndex((s, i) => i > ci && s === "upcoming");
    if (ci >= 0) {
      const t = runTimes(bells, runs[ci]);
      const progress = t ? (minOf(now) - toMin(t[0])) / Math.max(1, toMin(t[1]) - toMin(t[0])) : undefined;
      slots.push({ run: runs[ci], label: "Tagad", state: "current", when: t ? `vēl ${duration(toMin(t[1]) - minOf(now))}` : undefined, urgent: true, progress });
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

  const items = slots.map((slot) => {
    const { run, state } = slot;
    const o = openRun(run, day.date, schedule, due);
    const l = o.lesson;
    const times = runTimes(bells, run);
    const room = l.roomNumber?.trim();
    // Homework to hand in at this lesson that isn't ticked off yet.
    const homework = run.flatMap((x) => due.get(dueKey(day.date, x.lessonNumber)) ?? []).filter((x) => !isDone(x.task.id)).length;
    const meta = [l.lessonNumber != null && `${l.lessonNumber}. stunda`, times && (state === "current" ? `līdz ${times[1]}` : times[0]), room && `kab. ${room}`].filter(Boolean).join(", ");
    return { ...slot, o, l, homework, meta, room, times };
  });

  if (variant === "compact")
    return (
      <section aria-label="Stundas tagad" className="mb-2 divide-y">
        {items.map(({ label, when, urgent, o, l, room }) => (
          <button key={label} type="button" style={subjectStyle(l.classJournalName)} className="-mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-accent" onClick={() => onOpen(o)}>
            <span className="w-20 shrink-0 text-sm font-semibold text-muted-foreground">{label}</span>
            <span aria-hidden className="h-5 w-1 shrink-0 rounded-full bg-(--subj)" />
            <span className="min-w-0 flex-1 truncate font-semibold"><SubjectIcon name={l.classJournalName} />{l.classJournalName}</span>
            {room && <span className="shrink-0 text-sm text-muted-foreground">kab. {room}</span>}
            {when && <span className="shrink-0 text-sm tabular-nums">{urgent ? <Mark>{when}</Mark> : <span className="text-muted-foreground">{when}</span>}</span>}
          </button>
        ))}
      </section>
    );

  if (variant === "big") {
    const [first, ...rest] = items;
    return (
      <section aria-label="Stundas tagad" className="grid gap-2">
        <button type="button" style={subjectStyle(first.l.classJournalName)} className={cn("grid gap-2 rounded-2xl px-5 py-5 text-left min-[600px]:px-6", tintOf(first.state === "current" ? "current" : "upcoming"))} onClick={() => onOpen(first.o)}>
          <span className="flex items-baseline justify-between gap-3">
            <span className="font-semibold text-muted-foreground">{first.label}</span>
            {first.when && <span className="text-lg font-semibold tabular-nums">{first.urgent ? <Mark>{first.when}</Mark> : first.when}</span>}
          </span>
          <span className="flex items-start gap-3">
            <span className="min-w-0 flex-1 text-[1.75rem] leading-tight font-bold wrap-anywhere min-[600px]:text-[2.25rem]"><SubjectIcon name={first.l.classJournalName} />{first.l.classJournalName}</span>
            <Markers subject={first.l.classJournalName} homework={first.homework} test={first.o.test} evaluations={[]} />
          </span>
          {first.meta && <span className="text-muted-foreground tabular-nums">{first.meta}</span>}
          {first.progress != null && (
            <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-foreground/10">
              <span className="block h-full rounded-full bg-(--subj)" style={{ width: `${Math.round(Math.min(1, Math.max(0, first.progress)) * 100)}%` }} />
            </span>
          )}
        </button>
        {rest.map(({ label, when, o, l, meta }) => (
          <button key={label} type="button" style={subjectStyle(l.classJournalName)} className="flex items-center gap-3 rounded-xl px-5 py-3 text-left ring-1 ring-border hover:bg-accent" onClick={() => onOpen(o)}>
            <span className="text-sm font-semibold text-muted-foreground">{label}</span>
            <SubjectDot name={l.classJournalName} />
            <span className="min-w-0 flex-1 truncate font-semibold">{l.classJournalName}</span>
            <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{when ?? meta}</span>
          </button>
        ))}
      </section>
    );
  }

  return (
    <section aria-label="Stundas tagad" className="grid max-w-2xl grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2">
      {items.map(({ label, state, when, urgent, o, l, homework, meta }) => (
        <button key={label} type="button" style={subjectStyle(l.classJournalName)} className={cn("grid content-start gap-1 rounded-xl px-3.5 py-3 text-left", tintOf(state === "current" ? "current" : "upcoming"))} onClick={() => onOpen(o)}>
          <span className="flex items-baseline justify-between gap-2 text-sm">
            <span className="font-semibold text-muted-foreground">{label}</span>
            {when && (urgent ? <Mark>{when}</Mark> : <span className="text-muted-foreground tabular-nums">{when}</span>)}
          </span>
          <span className="flex items-start gap-2">
            <span className="line-clamp-2 min-w-0 flex-1 text-[1.0625rem] leading-snug font-semibold wrap-anywhere"><SubjectIcon name={l.classJournalName} />{l.classJournalName}</span>
            <Markers subject={l.classJournalName} homework={homework} test={o.test} evaluations={[]} />
          </span>
          {meta && <span className="text-sm text-muted-foreground tabular-nums">{meta}</span>}
        </button>
      ))}
    </section>
  );
}
