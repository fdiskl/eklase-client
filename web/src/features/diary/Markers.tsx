import { BookOpen } from "lucide-react";
import { Grade } from "../../ui/Grade";
import type { Evaluation } from "./types";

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
    <span className="inline-flex flex-wrap items-center justify-end gap-1">
      {test && <TestMark />}
      {homework > 0 && (
        <span className="grid size-5.5 place-items-center text-muted-foreground" title="Mājasdarbs">
          <BookOpen aria-hidden size={16} />
          <span className="visually-hidden">mājasdarbs</span>
        </span>
      )}
      {evaluations.map((e) =>
        e.isNonAttendance ? (
          <span key={e.id} className="grid size-6 place-items-center text-sm font-semibold text-muted-foreground" title="Kavējums">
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

/** "PD": a test. */
export const TestMark = () => (
  <span className="grid h-5.5 place-items-center rounded-sm border-[1.5px] border-current px-1.5 text-[0.6875rem] leading-none font-bold text-foreground" title="Pārbaudes darbs">
    <span aria-hidden>PD</span>
    <span className="visually-hidden">pārbaudes darbs</span>
  </span>
);
