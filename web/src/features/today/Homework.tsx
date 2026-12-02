import { useState } from "react";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { parseDate } from "../../lib/format";
import { useHomeworkDone } from "../../lib/local";
import { useSubjectColors } from "../../lib/subjects";
import { SubjectDot } from "../../ui/Card";
import { Chevron, Mark } from "../../ui/Controls";
import { plainText } from "../diary/data";
import { daysFrom, dueLabel, type DueTask } from "../diary/plan";
import type { OpenLesson } from "../diary/types";
import { openFor } from "./upcoming";
import { LIST, Module } from "./Module";

interface Props {
  items: DueTask[];
  /** Done state as it was when the page opened (see useDoneAtOpen). */
  wasDone: (id: number) => boolean;
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

/**
 * The done state as it was when the page opened. Call it in the page itself (not in something that mounts after data
 * loads): the list is ordered by it, so ticking an item never moves rows, and the order is redone on the next visit.
 */
export function useDoneAtOpen() {
  const { isDone } = useHomeworkDone();
  // isDone closes over the immutable map of this first render, so keeping it keeps the snapshot.
  const [snapshot] = useState(() => isDone);
  return snapshot;
}

/** Homework checklist. Items done before the page opened are at the bottom. Done state lives on this device only. */
export function Homework({ items, wasDone, onOpen, now }: Props) {
  useSubjectColors();
  const { isDone, toggle } = useHomeworkDone();
  // Depends only on the snapshot and the task itself, so a refetch slots new tasks in by due date and the rest keep their order.
  const sorted = [...items].sort(
    (a, b) =>
      Number(wasDone(a.task.id)) - Number(wasDone(b.task.id)) ||
      parseDate(a.date).getTime() - parseDate(b.date).getTime() ||
      (a.task.lessonNumberInDiary ?? 99) - (b.task.lessonNumberInDiary ?? 99) ||
      a.task.id - b.task.id,
  );
  const left = items.filter((x) => !isDone(x.task.id)).length;
  return (
    <Module title="Mājasdarbi" count={left ? `${left} jāizdara` : "viss izdarīts"}>
      <ul className={LIST}>
        {sorted.map((item) => {
          const { task: h, date } = item;
          const done = isDone(h.id);
          const text = plainText(h.task?.text) || (h.task?.attachments?.length ? "Uzdevums pielikumā" : "");
          const label = dueLabel(date, now);
          return (
            <li key={h.id} className="flex items-stretch">
              <label className="-ml-2 flex min-w-0 flex-1 cursor-pointer gap-3 rounded-lg py-3 pl-2 hover:bg-accent">
                <Checkbox className="mt-0.5 size-5.5 border-muted-foreground" checked={done} onCheckedChange={() => toggle(h.id)} />
                <span className={cn("min-w-0 flex-1", done && "text-muted-foreground")}>
                  <span className="flex items-baseline gap-2">
                    <SubjectDot name={h.journalName} />
                    <span className={cn("min-w-0 flex-1 truncate font-semibold", done && "line-through")}>{h.journalName}</span>
                    <span className="shrink-0 text-sm text-muted-foreground">{!done && daysFrom(date, now) <= 1 ? <Mark>{label}</Mark> : label}</span>
                  </span>
                  {text && <span className={cn("line-clamp-2 text-[0.9375rem] leading-snug wrap-anywhere", !done && "text-muted-foreground")}>{text}</span>}
                </span>
              </label>
              <button type="button" className="-mr-2 grid w-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={`${h.journalName}: atvērt uzdevumu`} onClick={() => onOpen(openFor(item))}>
                <Chevron />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="pt-2 text-[0.8125rem] text-muted-foreground">Atzīmētais paliek tikai šajā ierīcē.</p>
    </Module>
  );
}
