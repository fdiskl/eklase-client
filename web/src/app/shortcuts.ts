// Keyboard shortcuts: a fixed list of actions, each with a default key the user can change in Profile → Iestatījumi
// (stored on this device). Pages register handlers with useShortcuts(); one window listener dispatches them.
import { useEffect, useRef } from "react";
import { store } from "../lib/local";
import { NAV } from "./nav";

export interface ShortcutAction {
  id: string;
  label: string;
  group: string;
  key: string;
}

export const ACTIONS: ShortcutAction[] = [
  ...NAV.map((n, i) => ({ id: `go:${n.to}`, label: n.label, group: "Lapas", key: n.key ?? String(i + 1) })),
  { id: "week.prev", label: "Iepriekšējā nedēļa", group: "Dienasgrāmata", key: "ArrowLeft" },
  { id: "week.next", label: "Nākamā nedēļa", group: "Dienasgrāmata", key: "ArrowRight" },
  { id: "week.today", label: "Šodiena", group: "Dienasgrāmata", key: "t" },
  { id: "week.fit", label: "Nedēļa: vienā ekrānā", group: "Dienasgrāmata", key: "e" },
  { id: "week.short", label: "Nedēļa: īsumā (teksts saīsināts)", group: "Dienasgrāmata", key: "s" },
  { id: "week.full", label: "Nedēļa: pilnībā (viss teksts)", group: "Dienasgrāmata", key: "v" },
  { id: "search", label: "Meklēt", group: "Vispārīgi", key: "Ctrl+k" },
  { id: "search.alt", label: "Meklēt (otrs taustiņš)", group: "Vispārīgi", key: "/" },
  { id: "help", label: "Rādīt īsinājumtaustiņus", group: "Vispārīgi", key: "?" },
];

/** Action id → key combo, or null when the user turned it off. Missing = default. */
const overrides = store<Record<string, string | null>>("ek.shortcuts", {});
export const useShortcutOverrides = overrides.use;

const DEFAULTS = Object.fromEntries(ACTIONS.map((a) => [a.id, a.key]));

/** The key bound to each action right now. */
export function bindings(o = overrides.get()): Record<string, string | null> {
  return Object.fromEntries(ACTIONS.map((a) => [a.id, a.id in o ? o[a.id] : a.key]));
}

/** Bind `combo` to `id` (null = off). Another action using the same combo loses it; returns that action. */
export function setBinding(id: string, combo: string | null): ShortcutAction | undefined {
  const cur = bindings();
  const next = { ...overrides.get() };
  const taken = combo ? ACTIONS.find((a) => a.id !== id && cur[a.id] === combo) : undefined;
  if (taken) next[taken.id] = null;
  next[id] = combo;
  // Keep only real changes, so later default changes still apply.
  for (const k of Object.keys(next)) if (next[k] === DEFAULTS[k]) delete next[k];
  overrides.set(next);
  return taken;
}

export const resetBindings = () => overrides.set({});

const MODIFIERS = new Set(["Control", "Alt", "Shift", "Meta", "AltGraph", "CapsLock", "Dead", "Unidentified"]);

/**
 * "Ctrl+Alt+k", "Shift+ArrowLeft", "?" or null for a lone modifier. A printed character already reflects Shift
 * ("?" not "Shift+/"), so Shift is named only for keys like arrows.
 */
export function comboOf(e: KeyboardEvent): string | null {
  if (MODIFIERS.has(e.key)) return null;
  const char = e.key.length === 1;
  // Shift+letter stays distinguishable from the bare letter; "?" or "!" already carry their Shift.
  const upper = char && e.key !== e.key.toLowerCase();
  const key = e.key === " " ? "Space" : char ? e.key.toLowerCase() : e.key;
  const shift = e.shiftKey && (!char || upper);
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.metaKey && "Meta", shift && "Shift", key].filter(Boolean).join("+");
}

const NAMES: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Meta: "⌘",
  Escape: "Esc",
  Space: "Atstarpe",
  Enter: "Enter",
  PageUp: "PgUp",
  PageDown: "PgDn",
};

/** Combo as the keys to show: ["Ctrl", "K"]. */
export const keyLabels = (combo: string) => combo.split("+").map((k) => NAMES[k] ?? (k.length === 1 ? k.toUpperCase() : k));

// ---- Dispatch ----

const handlers = new Map<string, Set<() => void>>();

/** Ctrl/⌘ keys that edit text: a field keeps them even when an action is bound to one. */
const EDITING = new Set([..."acvxyzbiu"]);

const isTyping = (e: KeyboardEvent) => !!(e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable=''], [contenteditable='true']");
const dialogOpen = () => !!document.querySelector('[role="dialog"], [role="alertdialog"]');

function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented || e.isComposing) return;
  const combo = comboOf(e);
  if (!combo) return;
  const b = bindings();
  // ⌘ works wherever Ctrl does (⌘K), unless ⌘ itself is bound.
  const action = ACTIONS.find((a) => b[a.id] === combo) ?? ACTIONS.find((a) => combo.startsWith("Meta+") && b[a.id] === combo.replace("Meta+", "Ctrl+"));
  if (!action) return;
  const char = e.key.length === 1;
  const modified = e.ctrlKey || e.metaKey || e.altKey;
  // In a field, only combos that neither type nor edit text are ours.
  if (isTyping(e) && !(modified && char && !EDITING.has(e.key.toLowerCase()))) return;
  const set = handlers.get(action.id);
  const runs = !!set?.size && !dialogOpen();
  // A bound key never reaches the browser (Ctrl+K address bar, "/" quick find), even when it does nothing here: held
  // down, under a dialog, or on another page. Bare arrows, Space etc. still scroll and move focus when unused.
  if (runs || modified || char) e.preventDefault();
  // The most recently mounted handler wins (e.g. a page over the shell).
  if (runs && !e.repeat) [...set!].at(-1)!();
}

let listening = false;

/** Run these handlers (action id → function) while the component is mounted. */
export function useShortcuts(map: Record<string, () => void>) {
  const latest = useRef(map);
  latest.current = map;
  const ids = Object.keys(map).join();
  useEffect(() => {
    if (!listening) {
      window.addEventListener("keydown", onKey);
      listening = true;
    }
    const added = ids.split(",").filter(Boolean).map((id) => {
      const fn = () => latest.current[id]?.();
      if (!handlers.has(id)) handlers.set(id, new Set());
      handlers.get(id)!.add(fn);
      return [id, fn] as const;
    });
    return () => added.forEach(([id, fn]) => handlers.get(id)?.delete(fn));
  }, [ids]);
}
