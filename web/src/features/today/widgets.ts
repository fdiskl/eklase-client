// What the user writes into Today's own widgets (notes, to-do lists), by block id. Kept apart from the layout so typing
// doesn't rewrite the board, and synced to the account with a merge: a note keeps its newest text, a to-do list merges
// item by item (newest change of each item wins, deletions are kept as tombstones for a while), so lists edited on two
// devices keep both sets of changes. A parent has a separate set for each child.
import { useCallback } from "react";
import { childScope } from "../../lib/children";
import { store } from "../../lib/store";

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
  /** Last change to this item (ms). */
  t: number;
  /** Sort key: when it was added. */
  o: number;
  /** The day it's planned for (YYYY-MM-DD), for steps of a study plan. */
  due?: string;
  /** What made it: the test's key, for steps of a study plan. */
  src?: string;
  /** Deleted (kept so the deletion reaches other devices). */
  del?: true;
}

interface WidgetData {
  note?: { text: string; t: number };
  todo?: TodoItem[];
}
type Widgets = Record<string, WidgetData>;

export const NOTE_MAX = 10_000;
export const TODO_MAX = 200;
export const TODO_TEXT_MAX = 500;
const TOMBSTONE_DAYS = 60;

const uid = () => Math.random().toString(36).slice(2, 10);

/** The newer of two versions; on a tie, a fixed choice so every device ends up with the same value. */
function newer<T extends { t: number }>(a: T, b: T): T {
  if (a.t !== b.t) return a.t > b.t ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

const byOrder = (a: TodoItem, b: TodoItem) => a.o - b.o || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function mergeTodos(a: TodoItem[] = [], b: TodoItem[] = []): TodoItem[] {
  const out = new Map<string, TodoItem>();
  for (const x of [...a, ...b]) {
    if (!x || typeof x.id !== "string") continue;
    const cur = out.get(x.id);
    out.set(x.id, cur ? newer(cur, x) : x);
  }
  const cutoff = Date.now() - TOMBSTONE_DAYS * 86_400_000;
  return [...out.values()].filter((x) => !x.del || x.t > cutoff).sort(byOrder);
}

export function mergeWidgets(local: Widgets, remote: Widgets): Widgets {
  const out: Widgets = {};
  const ids = new Set([...Object.keys(local ?? {}), ...Object.keys(remote ?? {})]);
  for (const id of [...ids].sort()) {
    const l = local?.[id] ?? {}, r = remote?.[id] ?? {};
    const w: WidgetData = {};
    const note = l.note && r.note ? newer(l.note, r.note) : (l.note ?? r.note);
    if (note) w.note = note;
    if (l.todo || r.todo) w.todo = mergeTodos(l.todo, r.todo);
    out[id] = w;
  }
  return out;
}

const widgets = store<Widgets>("ek.widgets", {}, { sync: true, merge: mergeWidgets });

/** Where a block's contents are kept: the blocks are the same for all of a parent's children, what's in them is not. */
const slot = (id: string) => (childScope() ? `${childScope()}/${id}` : id);

function update(block: string, f: (w: WidgetData) => WidgetData) {
  const id = slot(block);
  const all = widgets.get();
  widgets.set({ ...all, [id]: f(all[id] ?? {}) });
}

// ---- notes ----

/** A note's text, and a setter. `fallback` is shown until the note is first edited (notes once kept in the layout). */
export function useNote(id: string, fallback = ""): [string, (text: string) => void] {
  const note = widgets.use()[slot(id)]?.note;
  const set = useCallback((text: string) => update(id, (w) => ({ ...w, note: { text: text.slice(0, NOTE_MAX), t: Date.now() } })), [id]);
  return [note ? note.text : fallback, set];
}

// ---- to-do lists ----

const EMPTY: TodoItem[] = [];

export function useTodos(id: string) {
  const all = widgets.use()[slot(id)]?.todo ?? EMPTY;
  const items = all.filter((x) => !x.del);
  const change = (itemId: string, patch: Partial<TodoItem>) =>
    update(id, (w) => ({ ...w, todo: (w.todo ?? []).map((x) => (x.id === itemId ? { ...x, ...patch, t: Date.now() } : x)) }));
  return {
    items,
    full: items.length >= TODO_MAX,
    add(text: string) {
      const clean = text.trim().slice(0, TODO_TEXT_MAX);
      if (!clean || items.length >= TODO_MAX) return;
      const now = Date.now();
      update(id, (w) => ({ ...w, todo: [...(w.todo ?? []), { id: uid(), text: clean, done: false, t: now, o: now }] }));
    },
    /** Put ready-made items in a list, maybe one created just now. Returns how many fitted. */
    addTo(listId: string, xs: { text: string; due?: string; src?: string }[]): number {
      const now = Date.now();
      const have = (widgets.get()[slot(listId)]?.todo ?? []).filter((x) => !x.del).length;
      const fit = xs.slice(0, Math.max(0, TODO_MAX - have));
      update(listId, (w) => ({ ...w, todo: [...(w.todo ?? []), ...fit.map((x, i) => ({ ...x, text: x.text.slice(0, TODO_TEXT_MAX), id: uid(), done: false, t: now, o: now + i }))] }));
      return fit.length;
    },
    toggle: (itemId: string, done: boolean) => change(itemId, { done }),
    rename(itemId: string, text: string) {
      const clean = text.trim().slice(0, TODO_TEXT_MAX);
      if (clean) change(itemId, { text: clean });
      else change(itemId, { del: true });
    },
    remove: (itemId: string) => change(itemId, { del: true }),
    clearDone() {
      const now = Date.now();
      update(id, (w) => ({ ...w, todo: (w.todo ?? []).map((x) => (x.done && !x.del ? { ...x, del: true, t: now } : x)) }));
    },
  };
}
