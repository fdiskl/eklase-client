import { time } from "../../lib/format";
import { Rich } from "../../ui/Rich";
import { isTestLesson, lessonsOf, realLessons, scheduledTestFor } from "./data";
import { LessonRow } from "./LessonRow";
import type { OpenLesson } from "./LessonSheet";
import type { DiaryDay, TestScheduleDay } from "./types";
import s from "./DayLessons.module.css";

interface Props {
  day: DiaryDay;
  schedule?: TestScheduleDay[];
  onOpen: (o: OpenLesson) => void;
  dense?: boolean;
  showHomework?: boolean;
}

/** A day's ruled lesson lines plus the class teacher's notes and behaviour entries. */
export function DayLessons({ day, schedule, onOpen, dense, showHomework = true }: Props) {
  // A day whose every slot is "--" is a holiday (e.g. 18 November): say so instead of listing empty slots.
  const lessons = realLessons(day).length ? lessonsOf(day) : [];
  const notes = day.diaryNotes ?? [];
  const behaviour = day.behaviourEntries ?? [];
  return (
    <>
      {lessons.length > 0 ? (
        <ul className={s.list}>
          {lessons.map((l, i) => {
            const scheduled = scheduledTestFor(schedule, day.date, l);
            const test = isTestLesson(l, scheduled);
            return (
              <LessonRow
                key={`${l.lessonNumber ?? "x"}-${i}`}
                lesson={l}
                test={test}
                dense={dense}
                showHomework={showHomework}
                onOpen={() => onOpen({ lesson: l, date: day.date, test, scheduled })}
              />
            );
          })}
        </ul>
      ) : (
        <p className={s.empty}>{day.isEmptyDay || lessonsOf(day).length ? "Brīvdiena, stundu nav." : "Šai dienai stundas nav ierakstītas."}</p>
      )}
      {(notes.length > 0 || behaviour.length > 0) && (
        <ul className={s.extras}>
          {notes.map((n, i) => (
            <li key={`n${i}`} className={s.extra}>
              <p className={s.extraHead}>Klases audzinātāja piezīme</p>
              <Rich html={n.text} />
              <p className={s.by}>
                {n.teacherName}, {time(n.timeCreated)}
              </p>
            </li>
          ))}
          {behaviour.map((b, i) => (
            <li key={`b${i}`} className={[s.extra, b.type === "negative" ? s.negative : s.positive].join(" ")}>
              <p className={s.extraHead}>
                {b.type === "negative" ? "Aizrādījums" : "Uzslava"}
                {b.disciplineName && <span className={s.by}> ({b.disciplineName})</span>}
              </p>
              <Rich html={b.recordText} />
              <p className={s.by}>{b.authorName}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
