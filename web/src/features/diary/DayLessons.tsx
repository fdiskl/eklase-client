import { parseDate, sameDay, time } from "../../lib/format";
import { useBells } from "../../lib/local";
import { useSubjectColors } from "../../lib/subjects";
import { Row, Ruled } from "../../ui/List";
import { Rich } from "../../ui/Rich";
import { isTestLesson, lessonsOf, scheduledTestFor } from "./data";
import type { OpenLesson } from "./LessonSheet";
import { Markers } from "./Markers";
import { hasBells, homeworkForRun, mergeRun, orderedLessons, runNumbers, runsOf, runState, startTime, type DueTask } from "./plan";
import type { DiaryDay, TestScheduleDay } from "./types";
import s from "./DayLessons.module.css";

interface Props {
  day: DiaryDay;
  schedule?: TestScheduleDay[];
  /** Homework by the lesson it's due for (from homeworkByDue). */
  due?: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

/** A day's lessons as coloured-stripe rows: time or number, subject, room, markers. Past lessons dim, the current one is marked. */
export function DayLessons({ day, schedule, due, onOpen, now }: Props) {
  useSubjectColors();
  const bells = useBells();
  const timed = hasBells(bells);
  const isToday = sameDay(parseDate(day.date), now);
  const lessons = orderedLessons(day);

  if (!lessons.length) return <p className={s.empty}>{emptyText(day)}</p>;

  return (
    <Ruled>
      {runsOf(lessons).map((run, i) => {
        const l = mergeRun(run);
        const last = run[run.length - 1].lessonNumber;
        const scheduled = run.map((x) => scheduledTestFor(schedule, day.date, x)).find(Boolean);
        const test = run.some((x) => isTestLesson(x, scheduledTestFor(schedule, day.date, x)));
        const homework = homeworkForRun(run, day.date, due);
        const state = isToday && timed ? runState(bells, run, now) : null;
        const start = timed ? startTime(bells, l.lessonNumber) : null;
        const room = l.roomNumber?.trim();
        return (
          <Row
            key={`${l.lessonNumber ?? "x"}-${i}`}
            subject={l.classJournalName}
            marked={state === "current"}
            lead={
              <span className={[s.lead, state === "past" && s.past].filter(Boolean).join(" ")}>
                {start ? (
                  <>
                    <span className={s.time}>{start}</span>
                    <span className={s.num}>{runNumbers(run)}</span>
                  </>
                ) : (
                  <span className={s.bigNum}>{runNumbers(run)}</span>
                )}
                {l.lessonNumber != null && <span className="visually-hidden"> stunda</span>}
              </span>
            }
            trail={
              <span className={[s.trail, state === "past" && s.past].filter(Boolean).join(" ")}>
                <Markers subject={l.classJournalName} homework={homework.length} test={test} evaluations={l.evaluations ?? []} />
                {room && (
                  <span className={s.room}>
                    <span className="visually-hidden">kabinets </span>
                    {room}
                  </span>
                )}
              </span>
            }
            onClick={() => onOpen({ lesson: l, date: day.date, test, scheduled, homework, to: last })}
          >
            <span className={[s.body, state === "past" && s.past].filter(Boolean).join(" ")}>
              <span className={s.subject}>{l.classJournalName}</span>
              {(state === "current" || l.isOnlyForCurrentWeek) && (
                <span className={s.meta}>
                  {state === "current" && <b className={s.now}>Tagad</b>}
                  {state === "current" && l.isOnlyForCurrentWeek && " · "}
                  {l.isOnlyForCurrentWeek && <span className={s.change}>izmaiņa</span>}
                </span>
              )}
              {state === "past" && <span className="visually-hidden">, beigusies</span>}
            </span>
          </Row>
        );
      })}
    </Ruled>
  );
}

/** Why a day has no lessons. A day whose every slot is "--" is a holiday (e.g. 18 November). */
export const emptyText = (day: DiaryDay) =>
  day.isEmptyDay || lessonsOf(day).length ? "Brīvdiena, stundu nav." : "Šai dienai stundas nav ierakstītas.";

/** The class teacher's notes and behaviour entries for a day. */
export function DayExtras({ day, label }: { day: DiaryDay; label?: string }) {
  const notes = day.diaryNotes ?? [];
  const behaviour = day.behaviourEntries ?? [];
  if (!notes.length && !behaviour.length) return null;
  return (
    <ul className={s.extras}>
      {notes.map((n, i) => (
        <li key={`n${i}`} className={s.extra}>
          <p className={s.extraHead}>
            {label && <span className={s.by}>{label}: </span>}Klases audzinātājas piezīme
          </p>
          <Rich html={n.text} />
          <p className={s.by}>
            {n.teacherName}, {time(n.timeCreated)}
          </p>
        </li>
      ))}
      {behaviour.map((b, i) => (
        <li key={`b${i}`} className={[s.extra, b.type === "negative" ? s.negative : s.positive].join(" ")}>
          <p className={s.extraHead}>
            {label && <span className={s.by}>{label}: </span>}
            {b.type === "negative" ? "Aizrādījums" : "Uzslava"}
            {b.disciplineName && <span className={s.by}> ({b.disciplineName})</span>}
          </p>
          <Rich html={b.recordText} />
          <p className={s.by}>{b.authorName}</p>
        </li>
      ))}
    </ul>
  );
}
