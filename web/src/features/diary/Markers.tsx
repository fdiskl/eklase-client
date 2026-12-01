import { Grade } from "../../ui/Grade";
import type { Evaluation } from "./types";
import s from "./Markers.module.css";

interface Props {
  subject: string;
  homework: number;
  test: boolean;
  evaluations: Evaluation[];
}

/** Small markers on a lesson: homework (book), test ("PD") and the grades themselves. Each has a text label. */
export function Markers({ subject, homework, test, evaluations }: Props) {
  if (!homework && !test && !evaluations.length) return null;
  return (
    <span className={s.markers}>
      {test && (
        <span className={s.test} title="Pārbaudes darbs">
          <span aria-hidden>PD</span>
          <span className="visually-hidden">pārbaudes darbs</span>
        </span>
      )}
      {homework > 0 && (
        <span className={s.hw} title="Mājasdarbs">
          <BookIcon />
          <span className="visually-hidden">mājasdarbs</span>
        </span>
      )}
      {evaluations.map((e) =>
        e.isNonAttendance ? (
          <span key={e.id} className={s.absent} title="Kavējums">
            {e.value}
            <span className="visually-hidden"> (kavējums)</span>
          </span>
        ) : (
          <Grade key={e.id} value={e.value} test={e.lesson?.isTest} size="sm" label={subject} />
        ),
      )}
    </span>
  );
}

export const BookIcon = () => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
    <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
  </svg>
);
