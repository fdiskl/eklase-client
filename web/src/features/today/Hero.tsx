import { Link } from "react-router-dom";
import { fullDate, parseDate, plural } from "../../lib/format";
import { DEFAULT_BELLS, useBells, type BellSchedule } from "../../lib/local";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Mark } from "../../ui/Controls";
import { cap, isTestLesson, scheduledTestFor, weekdayWhen } from "../diary/data";
import type { OpenLesson } from "../diary/LessonSheet";
import { daysFrom, duration, hasBells, homeworkForRun, lessonState, mergeRun, minutesUntil, orderedLessons, runNumbers, runsOf, runState, startTime, type DueTask } from "../diary/plan";
import type { DiaryDay, Lesson, TestScheduleDay } from "../diary/types";
import s from "./Hero.module.css";

export type Focus =
  /** A lesson is on now (only known with a bell schedule). `lesson` is the one on now, `run` its double period. */
  | { kind: "now"; day: DiaryDay; lesson: Lesson; run: Lesson[]; then?: Lesson[] }
  /** The next lesson today. */
  | { kind: "next"; day: DiaryDay; lesson: Lesson; run: Lesson[]; first: boolean; then?: Lesson[] }
  /** School's over today (or no school today): the next school day. */
  | { kind: "later"; day: DiaryDay; lesson: Lesson; run: Lesson[] }
  | { kind: "none" };

/**
 * What the student needs now. With a bell schedule it's exact; without one the common schedule is used
 * only to guess when the school day is over (no times are shown then).
 */
export function focusOf(today: DiaryDay | undefined, nextSchool: DiaryDay | undefined, bells: BellSchedule, now: Date): Focus {
  const timed = hasBells(bells);
  const sched = timed ? bells : DEFAULT_BELLS;
  const runs = today ? runsOf(orderedLessons(today)) : [];
  if (today && runs.length) {
    const states = runs.map((r) => runState(sched, r, now));
    const cur = timed ? states.indexOf("current") : -1;
    if (cur >= 0) {
      const run = runs[cur];
      const lesson = run.find((l) => lessonState(bells, l.lessonNumber, now) !== "past") ?? run[0];
      return { kind: "now", day: today, lesson, run, then: runs[cur + 1] };
    }
    // Lessons without bell times count as still to come.
    const nxt = states.findIndex((st) => st === "upcoming" || st === null || (!timed && st === "current"));
    if (nxt >= 0) return { kind: "next", day: today, lesson: runs[nxt][0], run: runs[nxt], first: nxt === 0, then: runs[nxt + 1] };
  }
  if (nextSchool) {
    const run = runsOf(orderedLessons(nextSchool))[0];
    if (run) return { kind: "later", day: nextSchool, lesson: run[0], run };
  }
  return { kind: "none" };
}

interface Props {
  focus: Focus;
  schedule?: TestScheduleDay[];
  due: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

/** The centre of the dashboard: the lesson that matters right now, big, in its subject colour. */
export function Hero({ focus, schedule, due, onOpen, now }: Props) {
  useSubjectColors();
  const bells = useBells();
  const timed = hasBells(bells);

  if (focus.kind === "none") {
    return (
      <section className={[s.hero, s.quiet].join(" ")} aria-label="Nākamā stunda">
        <p className={s.label}>Tuvākās divas nedēļas</p>
        <p className={s.subject}>Stundu nav</p>
        <p className={s.meta}>Brīvdienas! Citas nedēļas vari apskatīt dienasgrāmatā.</p>
      </section>
    );
  }

  const { day, run } = focus;
  const l = mergeRun(run);
  const room = l.roomNumber?.trim();
  const start = timed ? startTime(bells, l.lessonNumber) : null;
  const openRun = (r: Lesson[]) => {
    const scheduled = r.map((x) => scheduledTestFor(schedule, day.date, x)).find(Boolean);
    onOpen({
      lesson: mergeRun(r),
      date: day.date,
      test: r.some((x) => isTestLesson(x, scheduledTestFor(schedule, day.date, x))),
      scheduled,
      homework: homeworkForRun(r, day.date, due),
      to: r[r.length - 1].lessonNumber,
    });
  };
  const test = run.some((x) => isTestLesson(x, scheduledTestFor(schedule, day.date, x)));

  let label: string;
  let when: string | null = null;
  if (focus.kind === "now") {
    label = "Tagad";
    const left = minutesUntil(bells, focus.lesson.lessonNumber, "end", now);
    // In the break inside a double period the lesson "on now" hasn't started yet.
    const until = minutesUntil(bells, focus.lesson.lessonNumber, "start", now);
    if (until != null && until > 0) {
      label = "Starpbrīdis";
      when = `turpinās pēc ${duration(until)}`;
    } else {
      when = left != null ? `beidzas pēc ${duration(left)}` : null;
    }
  } else if (focus.kind === "next") {
    label = focus.first ? "Pirmā stunda" : "Nākamā stunda";
    const until = timed ? minutesUntil(bells, l.lessonNumber, "start", now) : null;
    when = until != null ? (until <= 90 ? `sākas pēc ${duration(until)}` : `sākas ${start}`) : null;
  } else {
    const n = daysFrom(day.date, now);
    label = n === 1 ? "Rīt" : n < 7 ? cap(weekdayWhen(parseDate(day.date))) : fullDate(day.date);
    when = start ? `sākas ${start}` : null;
  }
  const count = orderedLessons(day).length;
  const then = focus.kind !== "later" ? focus.then : undefined;

  return (
    <section className={s.hero} style={subjectStyle(l.classJournalName)} aria-label={label}>
      <div className={s.top}>
        <p className={s.label}>
          {label}
          {focus.kind === "later" && <span className={s.count}> · {plural(count, "stunda", "stundas")}</span>}
        </p>
        {when && <p className={s.when}>{when}</p>}
      </div>

      <button type="button" className={s.main} onClick={() => openRun(run)}>
        {focus.kind === "later" && <span className={s.kicker}>Pirmā stunda</span>}
        <span className={s.subject}>{l.classJournalName}</span>
        <span className={s.meta}>
          {room && <span className={s.room}>kab. {room}</span>}
          {l.lessonNumber != null && <span>{runNumbers(run)} stunda</span>}
          {start && !when && <span className="tnum">{start}</span>}
          {test && <Mark>Pārbaudes darbs</Mark>}
        </span>
      </button>

      {then && (
        <button type="button" className={s.then} style={subjectStyle(then[0].classJournalName)} onClick={() => openRun(then)}>
          <span className={s.thenLabel}>Pēc tam</span>
          <span className={s.thenDot} aria-hidden />
          <span className={s.thenSubject}>{then[0].classJournalName}</span>
          <span className={s.thenMeta}>
            {then[0].roomNumber?.trim() && `kab. ${then[0].roomNumber.trim()}`}
            {timed && startTime(bells, then[0].lessonNumber) && ` · ${startTime(bells, then[0].lessonNumber)}`}
          </span>
        </button>
      )}

      {!timed && (
        <Link to="/profile#zvani" className={s.setup}>
          Iestatīt zvanu laikus
        </Link>
      )}
    </section>
  );
}
