// "Plāno mācīšanos": splits the days before a test into a few steps and puts them in the to-do list on Today.
import { ListPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { addDays, isoDate, parseDate, startOfDay } from "../../lib/format";
import { dueLabel } from "../diary/plan";
import { getLayout, newBlock, setLayout, useLayout } from "../today/layout/store";
import { TODO_TEXT_MAX, useTodos } from "../today/widgets";
import { Button } from "../../ui/Controls";
import { daysFromToday } from "./data";
import type { UpcomingTest } from "./types";

const STEPS = ["Pārskatīt pierakstus un tēmas", "Atkārtot teoriju", "Atrisināt uzdevumus", "Pārbaudīt sevi un atkārtot grūtāko"];
/** Which steps fit when there are fewer days than steps. */
const PICK: Record<number, number[]> = { 1: [3], 2: [1, 3], 3: [1, 2, 3], 4: [0, 1, 2, 3] };
/** Studying for one test is spread over at most this many days. */
const SPREAD = 8;

interface Step {
  text: string;
  date: string;
  on: boolean;
}

/** Steps for a test `days` days away (≥ 1), the last one the day before it. */
export function suggest(days: number, now = new Date()): Step[] {
  const count = Math.min(STEPS.length, days);
  const span = Math.min(days, SPREAD) - 1;
  const today = startOfDay(now);
  return PICK[count].map((s, i) => {
    const before = count === 1 ? 1 : 1 + Math.round((span * (count - 1 - i)) / (count - 1));
    return { text: STEPS[s], date: isoDate(addDays(today, days - before)), on: true };
  });
}

const asDate = (day: string) => parseDate(`${day}T00:00:00`);

export function StudyPlan({ t }: { t: UpcomingTest }) {
  const days = daysFromToday(t.date);
  const list = useLayout().blocks.find((b) => b.type === "todo");
  const todos = useTodos(list?.id ?? "");
  const planned = list ? todos.items.filter((x) => x.src === t.key) : [];
  const [steps, setSteps] = useState<Step[] | null>(null);
  if (days < 1 && !planned.length) return null;

  const change = (i: number, patch: Partial<Step>) => setSteps((xs) => xs && xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const chosen = steps?.filter((x) => x.on && x.text.trim()) ?? [];

  const save = () => {
    // The steps live in a to-do list on Today: use the first one there, or put one on the board.
    let id = list?.id;
    if (!id) {
      const l = getLayout();
      const block = newBlock("todo", "list", 1);
      const at = l.blocks.findIndex((b) => b.type === "day");
      setLayout({ ...l, blocks: at < 0 ? [...l.blocks, block] : [...l.blocks.slice(0, at), block, ...l.blocks.slice(at)] });
      id = block.id;
    }
    const added = todos.addTo(id, chosen.map((x) => ({ text: `${t.subject}: ${x.text.trim()}`, due: x.date, src: t.key })));
    setSteps(null);
    if (added < chosen.length) toast.error("Darāmo darbu saraksts ir pilns", { description: "Izdzēs izdarītos un mēģini vēlreiz." });
    else toast.success("Pievienots darāmajiem darbiem", { description: list ? undefined : "Sākumlapā ir jauns bloks „Darāmie darbi”." });
  };

  return (
    <section>
      <h3 className="mb-1.5">Mācīšanās plāns</h3>
      {planned.length > 0 ? (
        <>
          <ul className="divide-y">
            {planned.map((x) => (
              <li key={x.id} className="flex min-h-12 items-center gap-3">
                <label className="-mx-2.75 grid size-11 shrink-0 cursor-pointer place-items-center">
                  <Checkbox className="size-5.5 border-muted-foreground" checked={x.done} onCheckedChange={(v) => todos.toggle(x.id, v === true)} aria-label={x.text} />
                </label>
                <span className={x.done ? "min-w-0 flex-1 text-muted-foreground line-through" : "min-w-0 flex-1"}>{x.text.replace(`${t.subject}: `, "")}</span>
                {x.due && <span className="shrink-0 text-sm text-muted-foreground">{dueLabel(asDate(x.due))}</span>}
              </li>
            ))}
          </ul>
          <button type="button" className="-mx-2 min-h-11 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-accent" onClick={() => planned.forEach((x) => todos.remove(x.id))}>
            Noņemt plānu
          </button>
        </>
      ) : steps ? (
        <>
          {/* Narrow dialogs put each day under its step, so the text keeps the whole line. */}
          <ul className="@container grid gap-3">
            {steps.map((x, i) => (
              <li key={i} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 @min-[28rem]:flex">
                <label className="-mx-2.75 grid size-11 shrink-0 cursor-pointer place-items-center">
                  <Checkbox className="size-5.5 border-muted-foreground" checked={x.on} onCheckedChange={(v) => change(i, { on: v === true })} aria-label={`Iekļaut: ${x.text}`} />
                </label>
                <Input value={x.text} maxLength={TODO_TEXT_MAX - 200} disabled={!x.on} onChange={(e) => change(i, { text: e.target.value })} aria-label={`${i + 1}. solis`} className="min-w-0 flex-1 pointer-coarse:h-11" />
                <select
                  value={x.date}
                  disabled={!x.on}
                  onChange={(e) => change(i, { date: e.target.value })}
                  aria-label={`${i + 1}. soļa diena`}
                  className="col-start-2 h-9 w-30 shrink-0 rounded-md border border-input bg-card px-2 text-sm disabled:opacity-50 pointer-coarse:h-11"
                >
                  {Array.from({ length: Math.min(days, 14) }, (_, k) => isoDate(addDays(asDate(t.date.slice(0, 10)), k - Math.min(days, 14)))).map((d) => (
                    <option key={d} value={d}>
                      {dueLabel(asDate(d))}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="primary" className="pointer-coarse:h-11" disabled={!chosen.length} onClick={save}>
              Pievienot darāmajiem darbiem
            </Button>
            <Button className="pointer-coarse:h-11" onClick={() => setSteps(null)}>
              Atcelt
            </Button>
          </div>
        </>
      ) : (
        <>
          <Button className="pointer-coarse:h-11" onClick={() => setSteps(suggest(days))}>
            <ListPlus aria-hidden /> Sastādīt plānu
          </Button>
        </>
      )}
    </section>
  );
}
