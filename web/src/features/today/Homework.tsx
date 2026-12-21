import { useState } from "react";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { parseDate } from "../../lib/format";
import { useHomeworkDone } from "../../lib/local";
import { useSubjectColors } from "../../lib/subjects";
import { SubjectDot } from "../../ui/Card";
import { Mark } from "../../ui/Controls";
import { plainText } from "../diary/data";
import { daysFrom, dueLabel, type DueTask } from "../diary/plan";
import type { OpenLesson } from "../diary/types";
import { openFor } from "./upcoming";
import { LIST, Module, ShowMore } from "./Module";

interface Props {
  items: DueTask[];
  /** Done state as it was when the page opened (see useDoneAtOpen). */
  wasDone: (id: number) => boolean;
  onOpen: (o: OpenLesson) => void;
  now: Date;
  /** list: subject, due day and the task; compact: one line each; byday: under a heading per due day. */
  variant?: "list" | "compact" | "byday";
  /** Rows shown before the expander (0 = all). */
  limit?: number;
}

/**
 * The done state as it was when the page opened. Call it in the page itself (not in something that mounts after data
 * loads): what was done then is hidden, so ticking an item never moves rows; it's gone on the next visit.
 */
export function useDoneAtOpen() {
  const { isDone } = useHomeworkDone();
  // isDone closes over the immutable map of this first render, so keeping it keeps the snapshot.
  const [snapshot] = useState(() => isDone);
  return snapshot;
}

/** Homework still to do; what was done before the page opened is left out. Done state lives on this device only. */
export function Homework({ items, wasDone, onOpen, now, variant = "list", limit = 0 }: Props) {
  useSubjectColors();
  const { isDone, toggle } = useHomeworkDone();
  // Depends only on the snapshot and the task itself, so a refetch slots new tasks in by due date and the rest keep their order.
  const sorted = items.filter((x) => !wasDone(x.task.id)).sort(
    (a, b) =>
      parseDate(a.date).getTime() - parseDate(b.date).getTime() ||
      (a.task.lessonNumberInDiary ?? 99) - (b.task.lessonNumberInDiary ?? 99) ||
      a.task.id - b.task.id,
  );
  const open = items.filter((x) => !isDone(x.task.id));
  const left = open.length;
  // Folded on phones, the heading is all that shows: say how many are due by tomorrow.
  const soon = open.filter((x) => daysFrom(x.date, now) <= 1).length;
  const count = left ? (
    <>
      {left} jāizdara{soon > 0 && <>, <Mark>{soon} līdz rītam</Mark></>}
    </>
  ) : undefined;
  const [all, setAll] = useState(false);
  const cut = limit > 0 && sorted.length > limit;
  const shown = cut && !all ? sorted.slice(0, limit) : sorted;
  const compact = variant === "compact";
  const row = (item: DueTask) => {
      const { task: h, date } = item;
      const done = isDone(h.id);
      const text = plainText(h.task?.text) || (h.task?.attachments?.length ? "Uzdevums pielikumā" : "");
      const label = dueLabel(date, now);
      return (
        <li key={h.id} className="flex items-stretch">
          <label className={cn("-ml-2 grid w-11 shrink-0 cursor-pointer justify-items-center rounded-lg hover:bg-accent", compact ? "pt-2.5" : "pt-3.5")}>
            <Checkbox className="size-5.5 border-muted-foreground" checked={done} onCheckedChange={() => toggle(h.id)} aria-label={`${h.journalName}: ${done ? "atzīmēt kā neizdarītu" : "atzīmēt kā izdarītu"}`} />
          </label>
          <button type="button" className={cn("-mr-2 flex min-w-0 flex-1 rounded-lg pr-2 text-left hover:bg-accent", compact ? "py-2.5" : "py-3")} onClick={() => onOpen(openFor(item))}>
            <span className={cn("min-w-0 flex-1", done && "text-muted-foreground")}>
              <span className="flex items-baseline gap-2">
                <SubjectDot name={h.journalName} />
                <span className={cn("min-w-0 truncate font-semibold", done && "line-through")}>{h.journalName}</span>
                {!done && daysFrom(h.timeCreated, now) >= -1 && <span className="shrink-0 text-sm font-semibold text-primary">jauns</span>}
                <span className="ml-auto shrink-0 text-sm text-muted-foreground">{!done && daysFrom(date, now) <= 1 ? <Mark>{label}</Mark> : label}</span>
              </span>
              {text && !compact && <span className={cn("line-clamp-1 text-[0.9375rem] leading-snug wrap-anywhere", !done && "text-muted-foreground")}>{text}</span>}
            </span>
          </button>
        </li>
      );
  };

  return (
    <Module title="Mājasdarbi" collapsible count={count}>
      {!sorted.length && <p className="py-3 text-muted-foreground">{items.length ? "Viss izdarīts." : "Mājasdarbu nav."}</p>}
      {variant === "byday" ? (
        groups(shown, now).map(([label, list]) => (
          <div key={label} className="mt-3 first:mt-1">
            <h3 className="text-sm font-semibold text-muted-foreground">{label}</h3>
            <ul className={LIST}>{list.map(row)}</ul>
          </div>
        ))
      ) : (
        <ul className={LIST}>{shown.map(row)}</ul>
      )}
      {cut && <ShowMore open={all} onToggle={() => setAll(!all)} label={`Rādīt visus ${sorted.length}`} />}
    </Module>
  );
}

/** Due-day groups in order: "Rīt", "Piektdien"… */
function groups(items: DueTask[], now: Date): [string, DueTask[]][] {
  const out = new Map<string, DueTask[]>();
  for (const x of items) {
    const label = dueLabel(x.date, now);
    const k = label.charAt(0).toUpperCase() + label.slice(1);
    out.set(k, [...(out.get(k) ?? []), x]);
  }
  return [...out];
}
