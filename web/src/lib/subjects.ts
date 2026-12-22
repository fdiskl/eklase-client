// Subject colours: every subject gets a stable colour from the palette (--s-0 … --s-11), used on every screen.
// In Profile a subject can be given another palette colour, any colour at all, and an emoji shown instead of its dot;
// those choices follow the account (the automatic ones stay on the device).
import type { CSSProperties } from "react";
import { keyFor } from "./account";
import { store } from "./store";

export const PALETTE_SIZE = 12;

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

/** Palette index, or a colour of the user's own ("#rrggbb"). */
export type SubjectColor = number | string;
const colors = store<Record<string, SubjectColor>>("ek.subjectColors", {}, { sync: true });
const icons = store<Record<string, string>>("ek.subjectIcons", {}, { sync: true });

const isColor = (v: unknown): v is SubjectColor => (typeof v === "number" ? Number.isInteger(v) && v >= 0 && v < PALETTE_SIZE : typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v));

/** The user's own choice for a subject, if any. */
export function subjectOverride(name: string): SubjectColor | undefined {
  const v = colors.get()?.[subjectKey(name)];
  return isColor(v) ? v : undefined;
}

/** The subject's emoji, or "". */
export function subjectIcon(name: string): string {
  const v = icons.get()?.[subjectKey(name)];
  return typeof v === "string" ? v.slice(0, 32) : "";
}

// People's avatars used to take slots in the automatic map (as "person <name>" keys); those entries are dropped on load.
function read(key: string): Record<string, number> {
  const all: Record<string, number> = JSON.parse(localStorage.getItem(keyFor(key)) ?? "{}");
  const kept = Object.entries(all).filter(([k]) => !k.startsWith("person "));
  if (kept.length === Object.keys(all).length) return all;
  const clean = Object.fromEntries(kept);
  localStorage.setItem(keyFor(key), JSON.stringify(clean));
  return clean;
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
      localStorage.setItem(keyFor(AUTO_KEY), JSON.stringify(auto));
    });
  }
  return best;
}

/** The colour in use: a palette index, or the user's own colour. */
export const subjectChoice = (name: string): SubjectColor => subjectOverride(name) ?? autoIndex(subjectKey(name));

/** CSS colour for a subject, e.g. for inline SVG. */
export function subjectColor(name: string): string {
  const c = subjectChoice(name);
  return typeof c === "string" ? c : `var(--s-${c})`;
}

/** Inline style that sets `--subj` for a subtree; CSS uses `var(--subj)` for stripes, dots and tints. */
export const subjectStyle = (name: string): CSSProperties => ({ "--subj": subjectColor(name) }) as CSSProperties;

/** `--subj` for a person: from the name alone, so people never take a subject's place in the automatic colours. */
export const personStyle = (name: string): CSSProperties => ({ "--subj": `var(--s-${hash(name) % PALETTE_SIZE})` }) as CSSProperties;

/** The map with one subject's entry set, or removed (null / ""). */
function withEntry<T>(map: Record<string, T> | null, name: string, v: T | null): Record<string, T> {
  const { [subjectKey(name)]: _, ...rest } = map ?? {};
  return v === null || v === "" ? rest : { ...rest, [subjectKey(name)]: v };
}
export const setSubjectColor = (name: string, c: SubjectColor | null) => colors.set(withEntry(colors.get(), name, c));
export const setSubjectIcon = (name: string, icon: string) => icons.set(withEntry(icons.get(), name, icon));

/** Re-render when colours or icons change (use in any component that shows subject colours via subjectStyle). */
export function useSubjectColors() {
  colors.use();
  icons.use();
}
