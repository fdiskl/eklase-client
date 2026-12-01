import { fullDate, parseDate, sameDay } from "../../lib/format";
import { useBells } from "../../lib/local";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { isTestLesson, realLessons, scheduledTestFor, weekdayAbbr } from "./data";
import { emptyText } from "./DayLessons";
import type { OpenLesson } from "./LessonSheet";
import { Markers } from "./Markers";
import { hasBells, homeworkFor, lessonState, type DueTask } from "./plan";
import type { DiaryDay, Lesson, TestScheduleDay } from "./types";
import s from "./WeekGrid.module.css";

interface Props {
  /** Days to show as columns (already filtered to Mon–Fri plus weekend days with content). */
  days: DiaryDay[];
  schedule?: TestScheduleDay[];
  due: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

/** Lesson numbers that appear in the week, as a contiguous range (gaps stay as blank rows). */
function slotsOf(days: DiaryDay[]) {
  const nums = days.flatMap((d) => realLessons(d).map((l) => l.lessonNumber)).filter((n): n is number => n != null);
  const slots: (number | null)[] = [];
  if (nums.length) for (let n = Math.min(...nums); n <= Math.max(...nums); n++) slots.push(n);
  if (days.some((d) => realLessons(d).some((l) => l.lessonNumber == null))) slots.push(null);
  return slots;
}

/** Desktop timetable: days as columns, lesson numbers as rows, each lesson a block tinted with its subject colour. */
export function WeekGrid({ days, schedule, due, onOpen, now }: Props) {
  useSubjectColors();
  const bells = useBells();
  const timed = hasBells(bells);
  const slots = slotsOf(days);
  if (!slots.length) return null;

  return (
    <div className={s.wrap}>
      <table className={s.grid}>
        <caption className="visually-hidden">Stundu saraksts</caption>
        <colgroup>
          <col className={s.slotCol} />
          {days.map((d) => (
            <col key={d.date} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <td />
            {days.map((d) => {
              const date = parseDate(d.date);
              const today = sameDay(date, now);
              return (
                <th key={d.date} scope="col" className={today ? s.todayHead : undefined} aria-label={`${fullDate(date)}${today ? ", šodien" : ""}`}>
                  <span className={s.dayAbbr}>{weekdayAbbr(date)}</span>
                  <span className={s.dayNum}>{date.getDate()}</span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {slots.map((n, row) => (
            <tr key={n ?? "x"}>
              <th scope="row" className={s.slot}>
                <span className={s.slotNum}>{n != null ? `${n}.` : "–"}</span>
                {n != null && bells[n] && (
                  <span className={s.slotTime}>
                    {bells[n][0]}
                    <br />
                    {bells[n][1]}
                  </span>
                )}
              </th>
              {days.map((d) => {
                const today = sameDay(parseDate(d.date), now);
                const all = realLessons(d);
                if (!all.length) {
                  // A holiday or empty day: one cell down the whole column.
                  return row === 0 ? (
                    <td key={d.date} rowSpan={slots.length} className={[s.off, today && s.todayCol].filter(Boolean).join(" ")}>
                      <span>{emptyText(d)}</span>
                    </td>
                  ) : null;
                }
                const here = all.filter((l) => (l.lessonNumber ?? null) === n);
                return (
                  <td key={d.date} className={today ? s.todayCol : undefined}>
                    {here.map((l, i) => (
                      <Cell key={i} lesson={l} day={d} schedule={schedule} due={due} onOpen={onOpen} past={today && timed && lessonState(bells, l.lessonNumber, now) === "past"} current={today && timed && lessonState(bells, l.lessonNumber, now) === "current"} />
                    ))}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface CellProps {
  lesson: Lesson;
  day: DiaryDay;
  schedule?: TestScheduleDay[];
  due: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  past: boolean;
  current: boolean;
}

function Cell({ lesson: l, day, schedule, due, onOpen, past, current }: CellProps) {
  const scheduled = scheduledTestFor(schedule, day.date, l);
  const test = isTestLesson(l, scheduled);
  const homework = homeworkFor(l, day.date, due);
  const room = l.roomNumber?.trim();
  return (
    <button
      type="button"
      className={[s.cell, past && s.past, current && s.current].filter(Boolean).join(" ")}
      style={subjectStyle(l.classJournalName)}
      onClick={() => onOpen({ lesson: l, date: day.date, test, scheduled, homework })}
    >
      <span className={s.subject}>{l.classJournalName}</span>
      <span className={s.foot}>
        <span className={s.room}>
          {room && (
            <>
              <span className="visually-hidden">kabinets </span>
              {room}
            </>
          )}
          {l.isOnlyForCurrentWeek && <span className={s.change}> izmaiņa</span>}
          {current && <span className={s.now}> tagad</span>}
        </span>
        <Markers subject={l.classJournalName} homework={homework.length} test={test} evaluations={l.evaluations ?? []} />
      </span>
    </button>
  );
}
