import { Link } from "react-router-dom";
import { plural } from "../../lib/format";
import { useBells, useHomeworkDone } from "../../lib/local";
import { useSubjectColors } from "../../lib/subjects";
import { SubjectDot } from "../../ui/Card";
import { Mark } from "../../ui/Controls";
import { DayLessons } from "../diary/DayLessons";
import { dayTimes, dayTitle, duration, hasBells, minOf, minutesUntil, openRun, orderedLessons, runNumbers, runState, runTimes, startTime, toMin, type DueTask } from "../diary/plan";
import type { OpenLesson, TestScheduleDay } from "../diary/types";
import { useMedia } from "../diary/useMedia";
import { DayTimeline } from "./DayTimeline";
import type { Focus } from "./focus";

interface Props {
  focus: Focus;
  schedule?: TestScheduleDay[];
  due: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

/** The lesson that matters right now, when school ends, and the whole day as a timeline. */
export function Hero({ focus, schedule, due, onOpen, now }: Props) {
  useSubjectColors();
  const bells = useBells();
  const { isDone } = useHomeworkDone();
  const roomy = useMedia("(min-width: 1200px)");
  const timed = hasBells(bells);

  if (focus.kind === "none") {
    return (
      <section aria-label="Nākamā stunda">
        <p className="text-4xl leading-tight font-bold tracking-tight">Stundu nav</p>
        <p className="mt-1 text-muted-foreground">Nākamajās divās nedēļās stundas nav ierakstītas.</p>
      </section>
    );
  }

  const { day, run } = focus;
  const o = openRun(run, day.date, schedule, due);
  const l = o.lesson;
  const room = l.roomNumber?.trim();
  const times = runTimes(bells, run);
  const label = heroLabel();
  const lessons = orderedLessons(day);
  const span = dayTimes(bells, day);
  const ahead = focus.kind === "later" ? lessons : lessons.filter((x) => runState(bells, [x], now) !== "past");

  function heroLabel(): { text: string; when?: string } {
    if (focus.kind === "now") {
      // In the break inside a double period the lesson "on now" hasn't started yet.
      const until = minutesUntil(bells, focus.lesson.lessonNumber, "start", now);
      if (until != null && until > 0) return { text: "Starpbrīdis", when: `turpinās pēc ${duration(until)}` };
      const left = minutesUntil(bells, run[run.length - 1].lessonNumber, "end", now);
      return { text: "Tagad", when: left != null ? `vēl ${duration(left)}` : undefined };
    }
    const start = startTime(bells, l.lessonNumber);
    if (focus.kind === "next") {
      const until = minutesUntil(bells, l.lessonNumber, "start", now);
      return { text: focus.first ? "Pirmā stunda" : "Nākamā stunda", when: until == null ? undefined : until <= 90 ? `sākas pēc ${duration(until)}` : `sākas ${start}` };
    }
    return { text: `${dayTitle(day.date, now)} pirmā stunda`, when: start ? `sākas ${start}` : undefined };
  }

  // Evening: what that day asks for.
  const todo = focus.kind === "later" ? [...due.values()].flat().filter((x) => x.date === day.date.slice(0, 10)) : [];
  const left = todo.filter((x) => !isDone(x.task.id)).length;

  return (
    <section aria-label={label.text}>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
        <button type="button" className="-mx-3 grid min-w-0 gap-1 rounded-xl px-3 py-2 text-left hover:bg-accent" onClick={() => onOpen(o)}>
          <span className="flex flex-wrap items-center gap-x-2 text-[1.0625rem] font-semibold">
            <span>{label.text}</span>
            {label.when && (focus.kind === "later" ? <span className="text-muted-foreground">{label.when}</span> : <Mark>{label.when}</Mark>)}
          </span>
          <span className="flex items-center gap-3 text-3xl leading-tight font-bold tracking-tight wrap-anywhere sm:text-[2.5rem]">
            <SubjectDot name={l.classJournalName} size={18} />
            <span className="min-w-0">{l.classJournalName}</span>
          </span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[1.0625rem] text-muted-foreground tabular-nums">
            {room && <span className="font-semibold text-foreground">kab. {room}</span>}
            {l.lessonNumber != null && <span>{runNumbers(run)} stunda</span>}
            {times && <span>{times.join("–")}</span>}
            {o.test && <Mark>Pārbaudes darbs</Mark>}
          </span>
        </button>

        <div className="pb-2 tabular-nums sm:text-right">
          <p className="text-xl font-semibold">
            {focus.kind === "later" ? (span ? span.join("–") : plural(lessons.length, "stunda", "stundas")) : span ? `Skola beidzas ${span[1]}` : `Šodien ${plural(lessons.length, "stunda", "stundas")}`}
          </p>
          <p className="text-muted-foreground">
            {focus.kind === "later" ? (
              <>
                {span && `${plural(lessons.length, "stunda", "stundas")}, `}
                {!todo.length ? "mājasdarbu nav" : left ? `${plural(left, "mājasdarbs", "mājasdarbi")} vēl jāizdara` : "mājasdarbi izdarīti"}
              </>
            ) : span ? (
              `pēc ${duration(Math.max(0, toMin(span[1]) - minOf(now)))}, vēl ${plural(ahead.length, "mācību stunda", "mācību stundas")}`
            ) : null}
            {!timed && (
              <Link to="/profile#zvani" className="block font-semibold text-primary hover:underline">
                Iestatīt zvanu laikus
              </Link>
            )}
          </p>
        </div>
      </div>

      <div className="mt-4">
        {roomy ? (
          <DayTimeline day={day} schedule={schedule} due={due} onOpen={onOpen} now={now} />
        ) : (
          <DayLessons day={day} schedule={schedule} due={due} onOpen={onOpen} now={now} hidePast />
        )}
      </div>
    </section>
  );
}
