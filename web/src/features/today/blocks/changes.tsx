// "Kas mainījies": the log kept by lib/changes.ts, newest first.
import { BookOpen, DoorOpen, History, PenLine, Repeat, Star, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { clearChanges, useChanges, type Change, type ChangeKind } from "../../../lib/changes";
import { parseDate } from "../../../lib/format";
import { useSubjectColors } from "../../../lib/subjects";
import { SubjectDot } from "../../../ui/Card";
import { lessonLink } from "../../diary/link";
import { dueLabel } from "../../diary/plan";
import { useGradeParam } from "../../grades/GradeSheet";
import type { BlockDef, BlockProps } from "../layout/types";
import { LIST, Module, ROW, ShowMore } from "../Module";
import { Nothing } from "./shared";

const ICON: Record<ChangeKind, LucideIcon> = { lesson: Repeat, room: DoorOpen, test: PenLine, homework: BookOpen, grade: Star };

function ChangeRow({ c, onGrade }: { c: Change; onGrade: (id: number) => void }) {
  const Icon = ICON[c.kind];
  const body = (
    <>
      <Icon aria-hidden size={18} className="shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 font-medium">
          <SubjectDot name={c.subject} />
          <span className="truncate">{c.subject}</span>
        </span>
        <span className="line-clamp-2 text-sm text-muted-foreground">{c.text}</span>
      </span>
      <span className="shrink-0 text-right text-sm text-muted-foreground">
        {dueLabel(parseDate(`${c.date}T00:00:00`))}
        {c.n != null && <span className="block text-xs">{c.n}. stunda</span>}
      </span>
    </>
  );
  return (
    <li>
      {c.gradeId != null ? (
        <button type="button" className={ROW} onClick={() => onGrade(c.gradeId!)}>
          {body}
        </button>
      ) : (
        <Link className={ROW} to={lessonLink(c.date, c.n, c.subject)}>
          {body}
        </Link>
      )}
    </li>
  );
}

function Changes({ opt, editing }: BlockProps) {
  useSubjectColors();
  const log = useChanges();
  const [, openGrade] = useGradeParam();
  const [all, setAll] = useState(false);
  const max = opt<number>("max");
  if (!log.length) return <Nothing editing={editing} title="Kas mainījies" text="Kopš pēdējās reizes izmaiņu nav." />;
  return (
    <Module title="Kas mainījies" count={log.length} collapsible>
      <ul className={LIST}>
        {(all ? log : log.slice(0, max)).map((c) => (
          <ChangeRow key={c.id} c={c} onGrade={openGrade} />
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-x-6">
        {log.length > max && <ShowMore open={all} onToggle={() => setAll(!all)} label={`Rādīt visas ${log.length}`} />}
        <button type="button" className="-mx-2 min-h-11 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-accent" onClick={clearChanges}>
          Notīrīt
        </button>
      </div>
    </Module>
  );
}

export const CHANGES_BLOCK: BlockDef = {
  type: "changes",
  name: "Kas mainījies",
  description: "Stundu maiņas, jauni mājasdarbi un laboti vērtējumi kopš pēdējās reizes.",
  icon: History,
  span: 1,
  fold: true,
  variants: [{ id: "list", name: "Saraksts" }],
  options: [{ key: "max", label: "Rindas uzreiz", kind: "select", default: 5, choices: [3, 5, 8].map((x) => ({ value: x, label: String(x) })), hint: "Salīdzina šajā ierīcē, kad atver sākumlapu." }],
  Component: Changes,
};
