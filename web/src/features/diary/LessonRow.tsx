import { Grade } from "../../ui/Grade";
import { Mark } from "../../ui/Controls";
import { isNoLesson, plainText, topicText } from "./data";
import type { Evaluation, Lesson } from "./types";
import s from "./LessonRow.module.css";

/** Grades for a lesson; absence marks ("n") are written in pencil, not red. */
export function LessonGrades({ evaluations, subject }: { evaluations: Evaluation[]; subject: string }) {
  if (!evaluations.length) return null;
  return (
    <span className={s.grades}>
      {evaluations.map((e) =>
        e.isNonAttendance ? (
          <span key={e.id} className={s.absent} title="Kavējums">
            {e.value}
            <span className="visually-hidden"> (kavējums)</span>
          </span>
        ) : (
          <Grade key={e.id} value={e.value} test={e.lesson?.isTest} size="sm" label={`${subject}${e.lesson?.isTest ? ", pārbaudes darbs" : ""}`} />
        ),
      )}
    </span>
  );
}

/** Subject name; tests get the highlighter. */
export function Subject({ name, test }: { name: string; test: boolean }) {
  // The timetable uses "--" for a slot with no lesson (e.g. a cancelled one).
  if (isNoLesson(name)) return <span className={s.noLesson}>Stundas nav</span>;
  return test ? (
    <>
      <Mark>{name}</Mark>
      <span className="visually-hidden">, pārbaudes darbs</span>
    </>
  ) : (
    <>{name}</>
  );
}

interface Props {
  lesson: Lesson;
  test: boolean;
  onOpen: () => void;
  /** Show homework given for this lesson (diary). Today lists homework separately. */
  showHomework?: boolean;
  /** Clamp the topic to one line (dense views). */
  dense?: boolean;
}

/** One ruled line of the diary: number, subject, room, topic, homework, grades. */
export function LessonRow({ lesson: l, test, onOpen, showHomework = true, dense }: Props) {
  const topic = topicText(l);
  const homework = (l.homeTasks ?? []).map((h) => plainText(h.task?.text) || (h.task?.attachments?.length ? "Pielikumā" : "")).filter(Boolean);
  const evaluations = l.evaluations ?? [];
  return (
    <li className={s.row}>
      <button type="button" className={[s.inner, dense && s.denseRow].filter(Boolean).join(" ")} onClick={onOpen}>
        <span className={s.num} aria-hidden={l.lessonNumber == null}>
          {l.lessonNumber != null ? (
            <>
              <span className="visually-hidden">Stunda </span>
              {l.lessonNumber}.
            </>
          ) : (
            "–"
          )}
        </span>
        <span className={s.body}>
          <span className={s.head}>
            <span className={s.subject}>
              <Subject name={l.classJournalName} test={test} />
            </span>
            {l.roomNumber?.trim() && (
              <span className={s.room}>
                <span className="visually-hidden">kabinets </span>
                {l.roomNumber.trim()}
              </span>
            )}
            {l.isOnlyForCurrentWeek && <span className={s.change}>izmaiņa</span>}
          </span>
          {topic && <span className={[s.topic, dense && s.dense].filter(Boolean).join(" ")}>{topic}</span>}
          {showHomework && homework.length > 0 && (
            <span className={s.homework}>
              <span className={s.hwLabel}>Mājās:</span> {homework.join(" ")}
            </span>
          )}
        </span>
        <LessonGrades evaluations={evaluations} subject={l.classJournalName} />
      </button>
    </li>
  );
}
