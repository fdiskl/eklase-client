// Subject colours: every subject gets a stable colour from the palette (--s-0 … --s-11), used on every screen.
// Users can override a subject's colour in Profile; overrides live in localStorage.
import { useSyncExternalStore, type CSSProperties } from "react";

export const PALETTE_SIZE = 12;
const KEY = "ek.subjectColors";

/** Normalise subject names so "Matemātika I/II" and "Matemātika I" share a colour, and so do the
 *  diary's classJournalName and the grades' disciplineName. */
export function subjectKey(name: string): string {
  return name
    .toLocaleLowerCase("lv-LV")
    .replace(/\(.*?\)/g, "")
    .replace(/\b(i{1,3}|iv|v)(\/(i{1,3}|iv|v))?\b/g, "")
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return h >>> 0;
}

type Overrides = Record<string, number>;
let overrides: Overrides = load();
const listeners = new Set<() => void>();

// People's avatars used to take slots in these maps (as "person <name>" keys); those entries are dropped on load.
function read(key: string): Overrides {
  const all: Overrides = JSON.parse(localStorage.getItem(key) ?? "{}");
  const kept = Object.entries(all).filter(([k]) => !k.startsWith("person "));
  if (kept.length === Object.keys(all).length) return all;
  const clean = Object.fromEntries(kept);
  localStorage.setItem(key, JSON.stringify(clean));
  return clean;
}

function load(): Overrides {
  try {
    return read(KEY);
  } catch {
    return {};
  }
}

// Automatic assignments: each new subject gets the least-used colour (starting from its hash), and the
// choice is remembered so colours stay stable. Hashing alone put 3 of ~15 subjects on the same colour.
const AUTO_KEY = "ek.subjectColorsAuto";
const auto: Record<string, number> = (() => {
  try {
    return read(AUTO_KEY);
  } catch {
    return {};
  }
})();
let autoSaveQueued = false;

function autoIndex(k: string): number {
  if (auto[k] !== undefined) return auto[k];
  const used = new Array(PALETTE_SIZE).fill(0);
  for (const i of Object.values(auto)) used[i]++;
  const start = hash(k) % PALETTE_SIZE;
  let best = start;
  for (let step = 0; step < PALETTE_SIZE; step++) {
    const i = (start + step) % PALETTE_SIZE;
    if (used[i] < used[best]) best = i;
  }
  auto[k] = best;
  if (!autoSaveQueued) {
    autoSaveQueued = true;
    queueMicrotask(() => {
      autoSaveQueued = false;
      localStorage.setItem(AUTO_KEY, JSON.stringify(auto));
    });
  }
  return best;
}

/** Palette index for a subject. */
export function subjectIndex(name: string): number {
  const k = subjectKey(name);
  return overrides[k] ?? autoIndex(k);
}

/** CSS colour for a subject, e.g. for inline SVG. */
export const subjectColor = (name: string) => `var(--s-${subjectIndex(name)})`;

/** Inline style that sets `--subj` for a subtree; CSS uses `var(--subj)` for stripes, dots and tints. */
export const subjectStyle = (name: string): CSSProperties => ({ "--subj": subjectColor(name) }) as CSSProperties;

/** `--subj` for a person: from the name alone, so people never take a subject's place in the automatic colours. */
export const personStyle = (name: string): CSSProperties => ({ "--subj": `var(--s-${hash(name) % PALETTE_SIZE})` }) as CSSProperties;

export function setSubjectColor(name: string, index: number | null) {
  const k = subjectKey(name);
  overrides = { ...overrides };
  if (index === null) delete overrides[k];
  else overrides[k] = index;
  localStorage.setItem(KEY, JSON.stringify(overrides));
  listeners.forEach((l) => l());
}

/** Re-render when colours change (use in any component that shows subject colours via subjectStyle). */
export function useSubjectColors() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => overrides,
  );
}
