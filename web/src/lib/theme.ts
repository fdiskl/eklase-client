// Themes and appearance. A theme is a dozen base colours; every token in tokens.css is derived from them here and set
// inline on <html>, so a theme changes the whole app (Tailwind/shadcn colours point at the same tokens, see app.css).
// `data-dark` on <html> drives Tailwind's `dark:` variant, so it follows the theme, not the system.
// Applied before the first render (main.tsx), so there's no flash. Everything lives on this device.
import { store } from "./store";
import { THEMES } from "./themes";

export interface ThemeColors {
  /** App background. */
  bg: string;
  /** Cards, panels, nav rail. */
  surface: string;
  /** Primary text. */
  text: string;
  /** Secondary text. */
  sub: string;
  /** Links, selected nav, primary buttons. */
  accent: string;
  /** Highlighter for urgent things (today, a test soon, unread). */
  hl: string;
  red: string;
  green: string;
  blue: string;
  /** Amber/orange, for 5–6 grades. */
  yellow: string;
  /** Inset areas inside cards; derived when left out. */
  surface2?: string;
  /** 12 subject colours; the default light/dark set when left out. */
  subjects?: string[];
}

export interface Theme {
  id: string;
  name: string;
  dark: boolean;
  c: ThemeColors;
  /** Exact token values that win over the derived ones (the default themes use it to stay pixel-identical). */
  exact?: Partial<Record<Token, string>>;
}

export type Token =
  | "paper" | "sheet" | "sheet-2" | "ink" | "pencil" | "faint" | "rule" | "rule-strong" | "accent" | "accent-ink"
  | "hover" | "accent-soft" | "focus" | "red" | "red-soft" | "hl" | "hl-soft" | "hl-ink" | "ok"
  | "g-top" | "g-good" | "g-mid" | "g-low" | "g-none" | "shadow-pop" | "desk";

export const LIGHT_SUBJECTS = ["#3b82f6", "#8b5cf6", "#ec4899", "#ef4444", "#f97316", "#eab308", "#65a30d", "#16a34a", "#0d9488", "#0891b2", "#6366f1", "#a16207"];
export const DARK_SUBJECTS = ["#60a5fa", "#a78bfa", "#f472b6", "#f87171", "#fb923c", "#facc15", "#a3e635", "#4ade80", "#2dd4bf", "#22d3ee", "#818cf8", "#d6a35c"];

// ---- Colour maths (hex in, hex out, so Telegram and <meta theme-color> get plain values) ----

type RGB = [number, number, number];

export function parseHex(hex: unknown): RGB | null {
  if (typeof hex !== "string") return null;
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

const toHex = (c: RGB) => "#" + c.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, "0")).join("");

/** `a` with `t` (0–1) of `b` mixed in. */
export function mix(a: string, b: string, t: number): string {
  const x = parseHex(a), y = parseHex(b);
  if (!x || !y) return a;
  return toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB);
}

/** #rrggbb + alpha → #rrggbbaa. */
export const alpha = (hex: string, a: number) => toHex(parseHex(hex) ?? [0, 0, 0]) + Math.round(a * 255).toString(16).padStart(2, "0");

export function luminance(hex: string): number {
  const c = parseHex(hex);
  if (!c) return 0;
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** `color` moved towards `to` just enough to reach `min` contrast on `bg` (unchanged when it already does). */
export function readable(color: string, bg: string, to: string, min: number): string {
  if (contrast(color, bg) >= min) return color;
  for (let t = 0.05; t <= 1; t += 0.05) {
    const c = mix(color, to, t);
    if (contrast(c, bg) >= min) return c;
  }
  return to;
}

/** Whichever of `dark`/`light` reads better on `bg`. */
export const inkOn = (bg: string, dark = "#111111", light = "#ffffff") => (contrast(bg, dark) >= contrast(bg, light) ? dark : light);

// ---- Theme → tokens ----

export function tokens(t: Theme): Record<string, string> {
  const { dark } = t;
  // Small text in accent and grade colours must read at 4.5:1 on cards (grade chips sit on a 13% tint of their colour).
  const fix = (x: string, min = 4.5) => readable(x, t.c.surface, t.c.text, min);
  const c = { ...t.c, accent: fix(t.c.accent), sub: readable(t.c.sub, t.c.surface2 ?? mix(t.c.surface, t.c.text, dark ? 0.07 : 0.045), t.c.text, 4.5), red: fix(t.c.red, 4.9), green: fix(t.c.green, 4.9), blue: fix(t.c.blue, 4.9), yellow: fix(t.c.yellow, 4.9) };
  const out: Record<string, string> = {
    paper: c.bg,
    // The desk the page lies on (desktop shell: nav rail and the margin around the page sheet). A step away from bg,
    // darker in both modes, so the page reads as a sheet laid on top.
    desk: dark ? mix(c.bg, "#000000", 0.32) : mix(c.bg, mix(c.text, c.accent, 0.35), 0.06),
    sheet: c.surface,
    "sheet-2": c.surface2 ?? mix(c.surface, c.text, dark ? 0.07 : 0.045),
    ink: c.text,
    pencil: c.sub,
    faint: mix(c.sub, c.surface, 0.35),
    rule: mix(c.surface, c.text, dark ? 0.12 : 0.1),
    "rule-strong": mix(c.surface, c.text, dark ? 0.22 : 0.2),
    accent: c.accent,
    "accent-ink": inkOn(c.accent, mix(c.bg, "#000000", dark ? 0 : 0.85), "#ffffff"),
    hover: mix(c.surface, c.text, dark ? 0.08 : 0.05),
    "accent-soft": alpha(c.accent, dark ? 0.12 : 0.07),
    focus: c.accent,
    red: c.red,
    "red-soft": alpha(c.red, dark ? 0.12 : 0.08),
    hl: c.hl,
    "hl-soft": alpha(c.hl, dark ? 0.15 : 0.2),
    "hl-ink": inkOn(c.hl, "#111111", "#ffffff"),
    ok: c.green,
    "g-top": c.green,
    "g-good": c.blue,
    "g-mid": c.yellow,
    "g-low": c.red,
    "g-none": mix(c.sub, c.surface, 0.15),
    "shadow-pop": dark ? "0 12px 32px -8px #000c" : `0 12px 32px -8px ${alpha(mix(c.text, "#000000", 0.3), 0.2)}`,
  };
  Object.assign(out, t.exact);
  // Text on solid grade chips (tests): whichever of dark ink or the card colour reads better on the grade colour.
  for (const g of ["g-top", "g-good", "g-mid", "g-low", "g-none"]) out[`${g}-ink`] = inkOn(out[g], dark ? out.sheet : mix(c.text, "#000000", 0.3), dark ? "#ffffff" : out.sheet);
  const subjects = c.subjects?.length === 12 ? c.subjects : dark ? DARK_SUBJECTS : LIGHT_SUBJECTS;
  subjects.forEach((s, i) => (out[`s-${i}`] = s));
  return out;
}

// ---- Appearance settings ----

export type Radius = "sharp" | "normal" | "round";

export interface Appearance {
  /** A theme id, "auto" (follow the system with `light`/`dark`), or "custom". */
  theme: string;
  light: string;
  dark: string;
  custom: Theme;
  /** Text size, percent of the browser default. */
  scale: number;
  radius: Radius;
  /** Use the theme's own subject colours (when it has them). Off = the standard set. */
  themeSubjects: boolean;
}

export const DEFAULT_APPEARANCE: Appearance = {
  theme: "auto",
  light: "paper",
  dark: "ink",
  custom: { id: "custom", name: "Mana tēma", dark: true, c: { bg: "#1b1d24", surface: "#22252e", text: "#e7e9ee", sub: "#9aa0ad", accent: "#f2a65a", hl: "#f2d15a", red: "#f0646e", green: "#5ad19a", blue: "#6aa8f5", yellow: "#f2b45a" } },
  scale: 100,
  radius: "normal",
  themeSubjects: true,
};

const saved = store<Partial<Appearance>>("ek.appearance", {}, { sync: true });
/** Saved settings made safe: anything malformed falls back to the default for that field. */
function sanitize(v: unknown): Appearance {
  const a = v && typeof v === "object" && !Array.isArray(v) ? (v as Partial<Appearance>) : {};
  const d = DEFAULT_APPEARANCE;
  const str = (x: unknown, f: string) => (typeof x === "string" ? x : f);
  const cc = (a.custom && typeof a.custom === "object" && a.custom.c && typeof a.custom.c === "object" ? a.custom.c : {}) as Partial<ThemeColors>;
  const colors = Object.fromEntries((Object.keys(d.custom.c) as (keyof ThemeColors)[]).map((k) => [k, parseHex(cc[k]) ? cc[k] : d.custom.c[k]])) as unknown as ThemeColors;
  return {
    theme: str(a.theme, d.theme),
    light: str(a.light, d.light),
    dark: str(a.dark, d.dark),
    custom: { ...d.custom, name: str(a.custom?.name, d.custom.name), dark: typeof a.custom?.dark === "boolean" ? a.custom.dark : d.custom.dark, c: colors },
    scale: typeof a.scale === "number" && a.scale >= 80 && a.scale <= 140 ? a.scale : d.scale,
    radius: a.radius === "sharp" || a.radius === "round" ? a.radius : "normal",
    themeSubjects: typeof a.themeSubjects === "boolean" ? a.themeSubjects : d.themeSubjects,
  };
}

let lastRaw: unknown = Symbol();
let lastApp = DEFAULT_APPEARANCE;
const memo = (v: unknown) => (v === lastRaw ? lastApp : ((lastRaw = v), (lastApp = sanitize(v))));
export const getAppearance = (): Appearance => memo(saved.get());
export const useAppearance = (): Appearance => memo(saved.use());
export function setAppearance(patch: Partial<Appearance>) {
  saved.set({ ...saved.get(), ...patch });
  applyAppearance();
}
export const resetAppearance = () => {
  saved.set({});
  applyAppearance();
};

export const themeById = (id: string): Theme | undefined => THEMES.find((t) => t.id === id);

const systemDark = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches;

/** The theme in use right now. */
const BASE: (keyof ThemeColors)[] = ["bg", "surface", "text", "sub", "accent", "hl", "red", "green", "blue", "yellow"];
const valid = (t: Theme | undefined): t is Theme => !!t?.c && BASE.every((k) => typeof t.c[k] === "string" && !!parseHex(t.c[k] as string));

export function activeTheme(a = getAppearance()): Theme {
  if (a.theme === "custom") return valid(a.custom) ? a.custom : THEMES[systemDark() ? 1 : 0];
  if (a.theme === "auto") return themeById(systemDark() ? a.dark : a.light) ?? THEMES[systemDark() ? 1 : 0];
  return themeById(a.theme) ?? THEMES[0];
}

const RADII: Record<Radius, [number, number, number, number, number]> = {
  sharp: [2, 3, 4, 6, 4],
  normal: [6, 10, 14, 22, 12],
  round: [9, 14, 20, 28, 17],
};

let applied: Record<string, string> = {};

export function applyAppearance() {
  try {
    apply(getAppearance());
  } catch {
    apply(DEFAULT_APPEARANCE);
  }
}

function apply(a: Appearance) {
  const t = activeTheme(a);
  const root = document.documentElement;
  const vars = tokens(a.themeSubjects ? t : { ...t, c: { ...t.c, subjects: undefined } });
  const [sm, md, lg, xl, r12] = RADII[a.radius] ?? RADII.normal;
  Object.assign(vars, { "r-sm": `${sm}px`, "r-md": `${md}px`, "r-lg": `${lg}px`, "r-xl": `${xl}px`, "r-12": `${r12}px` });
  for (const k of Object.keys(applied)) if (!(k in vars)) root.style.removeProperty(`--${k}`);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(`--${k}`, v);
  applied = vars;
  root.style.colorScheme = t.dark ? "dark" : "light";
  root.toggleAttribute("data-dark", t.dark);
  root.dataset.theme = t.id;
  root.style.fontSize = a.scale === 100 ? "" : `${a.scale}%`;
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute("content", t.c.bg);
  window.dispatchEvent(new Event("ek-theme"));
}

let started = false;
/** Apply the saved appearance and keep "auto" in step with the system. Call once, before rendering. */
export function initAppearance() {
  if (started) return;
  started = true;
  applyAppearance();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => getAppearance().theme === "auto" && applyAppearance());
}
