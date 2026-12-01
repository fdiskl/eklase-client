import { parseDate } from "../../lib/format";
import { useHomeworkDone } from "../../lib/local";
import { useSubjectColors } from "../../lib/subjects";
import { SubjectDot } from "../../ui/Card";
import { Chevron } from "../../ui/Controls";
import { isTestLesson, plainText } from "../diary/data";
import type { OpenLesson } from "../diary/LessonSheet";
import { daysFrom, dueLabel, type DueTask } from "../diary/plan";
import s from "./Homework.module.css";

interface Props {
  items: DueTask[];
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

/** Homework checklist. Done items sink to the bottom, struck through. Done state lives on this device only. */
export function Homework({ items, onOpen, now }: Props) {
  useSubjectColors();
  const { isDone, toggle } = useHomeworkDone();
  const sorted = [...items].sort(
    (a, b) =>
      Number(isDone(a.task.id)) - Number(isDone(b.task.id)) ||
      parseDate(a.date).getTime() - parseDate(b.date).getTime() ||
      (a.task.lessonNumberInDiary ?? 99) - (b.task.lessonNumberInDiary ?? 99),
  );
  return (
    <ul className={s.list}>
      {sorted.map(({ task: h, lesson, date }) => {
        const done = isDone(h.id);
        const text = plainText(h.task?.text) || (h.task?.attachments?.length ? "Uzdevums pielikumā" : "");
        const id = `hw-${h.id}`;
        const soon = daysFrom(date, now) <= 1;
        return (
          <li key={h.id} className={[s.item, done && s.done].filter(Boolean).join(" ")}>
            <input id={id} type="checkbox" className={s.box} checked={done} onChange={() => toggle(h.id)} />
            <label htmlFor={id} className={s.label}>
              <span className={s.head}>
                <SubjectDot name={h.journalName} />
                <span className={s.subject}>{h.journalName}</span>
                <span className={[s.due, soon && !done && s.soon].filter(Boolean).join(" ")}>{dueLabel(date, now)}</span>
              </span>
              {text && <span className={s.text}>{text}</span>}
            </label>
            {lesson && (
              <button
                type="button"
                className={s.open}
                aria-label={`${h.journalName}: atvērt stundu`}
                onClick={() => onOpen({ lesson, date, test: isTestLesson(lesson), homework: [h] })}
              >
                <Chevron />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
