// The user's own widgets on Today: a note and a to-do list, written straight on the board. Their contents live in
// widgets.ts (synced to the account), not in the layout.
import { ListTodo, Plus, StickyNote, X } from "lucide-react";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { parseDate, plural } from "../../../lib/format";
import { Mark } from "../../../ui/Controls";
import { daysFrom, dueLabel } from "../../diary/plan";
import type { BlockDef, BlockProps } from "../layout/types";
import { Module } from "../Module";
import { NOTE_MAX, TODO_TEXT_MAX, useNote, useTodos, type TodoItem } from "../widgets";

/** A textarea that grows with its text. */
function GrowingText({ value, onChange, className, ...rest }: { value: string; onChange: (v: string) => void; className?: string; placeholder?: string; "aria-label": string; maxLength?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} rows={2} value={value} onChange={(e) => onChange(e.target.value)} className={cn("block w-full resize-none overflow-hidden bg-transparent outline-none placeholder:text-muted-foreground", className)} {...rest} />;
}

// ---------------------------------------------------------------- note

function Note({ block, opt }: BlockProps) {
  // Notes made before they could be edited on the board kept their text in the block's options.
  const [text, setText] = useNote(block.id, opt<string>("text"));
  const sticky = block.variant === "sticky";
  return (
    <Module title="Piezīme">
      <div className={cn("py-3", sticky && "mt-3 rounded-lg bg-urgent/20 px-4 ring-1 ring-urgent/40 focus-within:ring-2 focus-within:ring-urgent")}>
        <GrowingText
          value={text}
          onChange={setText}
          maxLength={NOTE_MAX}
          aria-label={block.title?.trim() || "Piezīme"}
          placeholder="Raksti šeit…"
          className={cn("min-h-12 leading-relaxed", !sticky && "-mx-2 rounded-md px-2 py-1 hover:bg-accent/60 focus:bg-transparent focus:ring-2 focus:ring-ring/40")}
        />
      </div>
    </Module>
  );
}

export const NOTE_BLOCK: BlockDef = {
  type: "note",
  name: "Piezīme",
  description: "Tava piezīme, ko raksti tieši uz tāfeles.",
  icon: StickyNote,
  span: 1,
  multiple: true,
  variants: [
    { id: "plain", name: "Vienkārša", description: "Teksts bez fona" },
    { id: "sticky", name: "Uzlīme", description: "Teksts izcelts ar marķiera krāsu" },
  ],
  // Only read, for notes written before the board could edit them.
  options: [{ key: "text", label: "Teksts", kind: "text", multiline: true, default: "", hidden: true }],
  Component: Note,
};

// ---------------------------------------------------------------- to-do list

function TodoRow({ item, compact, onToggle, onRename, onRemove }: { item: TodoItem; compact: boolean; onToggle: (done: boolean) => void; onRename: (text: string) => void; onRemove: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    if (draft !== null && draft.trim() !== item.text) onRename(draft);
    setDraft(null);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") save();
    else if (e.key === "Escape") {
      e.stopPropagation(); // don't close a dialog or leave the page
      setDraft(null);
    }
  };
  return (
    <li className={cn("group flex items-center gap-3", compact ? "min-h-10" : "min-h-12 pointer-coarse:min-h-13")}>
      <label className={cn("-mx-2.75 grid w-11 shrink-0 cursor-pointer place-items-center self-stretch", !compact && "min-h-11")}>
        <Checkbox className="size-5.5 border-muted-foreground" checked={item.done} onCheckedChange={(v) => onToggle(v === true)} aria-label={`${item.text}: ${item.done ? "atzīmēt kā neizdarītu" : "atzīmēt kā izdarītu"}`} />
      </label>
      {draft === null ? (
        <button type="button" className={cn("min-w-0 flex-1 py-1.5 text-left wrap-anywhere", item.done && "text-muted-foreground line-through")} onClick={() => setDraft(item.text)} title="Labot">
          {item.text}
        </button>
      ) : (
        <input
          autoFocus
          className="-mx-2 min-w-0 flex-1 rounded-md bg-transparent px-2 py-1.5 outline-none ring-2 ring-ring/40"
          aria-label="Labot darbu"
          value={draft}
          maxLength={TODO_TEXT_MAX}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          onBlur={save}
        />
      )}
      {item.due && draft === null && <Due day={item.due} done={item.done} />}
      <button
        type="button"
        aria-label={`Dzēst: ${item.text}`}
        className="-mr-2 grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-accent hover:text-destructive focus-visible:opacity-100 pointer-coarse:size-11 pointer-coarse:opacity-100"
        onClick={onRemove}
      >
        <X aria-hidden size={16} />
      </button>
    </li>
  );
}

/** When a planned item is for; marked when that's today or already past. */
function Due({ day, done }: { day: string; done: boolean }) {
  const date = parseDate(`${day}T00:00:00`);
  const label = dueLabel(date);
  return <span className="shrink-0 text-sm text-muted-foreground">{!done && daysFrom(date) <= 0 ? <Mark>{label}</Mark> : label}</span>;
}

function Todo({ block, opt }: BlockProps) {
  const { items, full, add, toggle, rename, remove, clearDone } = useTodos(block.id);
  const [text, setText] = useState("");
  const compact = block.variant === "compact";
  const hideDone = opt<boolean>("hideDone");
  // Planned ones first, by day; the rest as added.
  const open = items.filter((x) => !x.done).sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));
  const done = items.filter((x) => x.done);
  // Open ones first; done ones sink to the bottom (or are hidden).
  const shown = hideDone ? open : [...open, ...done];

  const submit = () => {
    add(text);
    setText("");
  };

  return (
    <Module title="Darāmie darbi" count={open.length ? `${open.length} jāizdara` : undefined}>
      {shown.length > 0 && (
        <ul className={cn("divide-y", compact ? "pt-1" : "pt-2")}>
          {shown.map((x) => (
            <TodoRow key={x.id} item={x} compact={compact} onToggle={(d) => toggle(x.id, d)} onRename={(t) => rename(x.id, t)} onRemove={() => remove(x.id)} />
          ))}
        </ul>
      )}
      <form
        className={cn("flex items-center gap-3", shown.length > 0 && "border-t", compact ? "min-h-10" : "min-h-12")}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Plus aria-hidden size={20} className="shrink-0 text-muted-foreground" />
        <input
          className="min-w-0 flex-1 bg-transparent py-2.5 outline-none placeholder:text-muted-foreground"
          aria-label="Jauns darbs"
          placeholder={full ? "Saraksts ir pilns" : "Pievienot darbu"}
          disabled={full}
          value={text}
          maxLength={TODO_TEXT_MAX}
          enterKeyHint="done"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setText(""), e.currentTarget.blur())}
        />
        {text.trim() && (
          <button type="submit" className="-my-1 rounded-md px-2 py-1.5 text-sm font-semibold text-primary hover:bg-accent pointer-coarse:min-h-11">
            Pievienot
          </button>
        )}
      </form>
      {done.length > 0 && (
        <p className="flex items-baseline gap-3 pt-1 text-sm text-muted-foreground">
          {hideDone && <span>{plural(done.length, "izdarīts paslēpts", "izdarīti paslēpti")}</span>}
          <button type="button" className="-my-1 rounded-md py-1.5 font-semibold text-primary hover:underline pointer-coarse:py-3" onClick={clearDone}>
            Dzēst izdarītos
          </button>
        </p>
      )}
    </Module>
  );
}

export const TODO_BLOCK: BlockDef = {
  type: "todo",
  name: "Darāmie darbi",
  description: "Tavs saraksts ar atzīmējamiem darbiem.",
  icon: ListTodo,
  span: 1,
  multiple: true,
  variants: [
    { id: "list", name: "Saraksts", description: "Ērti lielas rindas" },
    { id: "compact", name: "Kompakts", description: "Šaurākas rindas" },
  ],
  options: [{ key: "hideDone", label: "Paslēpt izdarītos", kind: "toggle", default: false }],
  Component: Todo,
};
