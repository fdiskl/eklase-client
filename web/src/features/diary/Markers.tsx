import { BookOpen, Paperclip } from "lucide-react";
import { Grade } from "../../ui/Grade";
import type { Evaluation } from "./types";

interface Props {
  subject: string;
  homework: number;
  test: boolean;
  /** Files attached to the topic, homework or test. */
  files?: number;
  evaluations: Evaluation[];
  /** Little room: a weighted grade gets a corner badge instead of its share, and a graded test drops "PD" (its pill is solid). */
  compact?: boolean;
}

/** Small markers on a lesson: homework (book), files (paperclip), test ("PD") and the grades themselves. Each has a text label. */
export function Markers({ subject, homework, test, files = 0, evaluations, compact }: Props) {
  if (!homework && !test && !files && !evaluations.length) return null;
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-1">
      {test && !(compact && evaluations.some((e) => !e.isNonAttendance && e.lesson?.isTest)) && <TestMark />}
      {homework > 0 && (
        <span className="grid size-5.5 place-items-center text-muted-foreground" title="Mājasdarbs">
          <BookOpen aria-hidden size={16} />
          <span className="visually-hidden">mājasdarbs</span>
        </span>
      )}
      {files > 0 && (
        <span className="inline-flex h-5.5 items-center gap-0.5 text-sm text-muted-foreground tabular-nums" title={files === 1 ? "1 pielikums" : `${files} pielikumi`}>
          <Paperclip aria-hidden size={15} />
          {files > 1 && <span aria-hidden>{files}</span>}
          <span className="visually-hidden">{files === 1 ? "1 pielikums" : `${files} pielikumi`}</span>
        </span>
      )}
      {evaluations.map((e) =>
        e.isNonAttendance ? (
          <span key={e.id} className="grid size-6 place-items-center text-sm font-semibold text-muted-foreground" title="Kavējums">
            {e.value}
            <span className="visually-hidden"> (kavējums)</span>
          </span>
        ) : (
          <Grade key={e.id} value={e.value} test={e.lesson?.isTest} size="sm" label={subject} id={e.id} weighted={e.isWeighted} compact={compact} />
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
