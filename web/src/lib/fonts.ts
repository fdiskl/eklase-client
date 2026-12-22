// The app's typefaces. Onest is part of the app; the others are downloaded only when picked (or shown in the picker).
// Check a new one with Latvian text first: Caveat, for one, has the letters but draws the macrons over their neighbours.
const FALLBACK = '"Onest Variable", system-ui, sans-serif';

export interface Font {
  id: string;
  name: string;
  hint: string;
  family: string;
  load?: () => Promise<unknown>;
}

export const FONTS: Font[] = [
  { id: "onest", name: "Onest", hint: "Parastais", family: '"Onest Variable", system-ui, -apple-system, "Segoe UI", sans-serif' },
  { id: "nunito", name: "Nunito", hint: "Apaļīgs", family: `"Nunito Variable", ${FALLBACK}`, load: () => import("@fontsource-variable/nunito/index.css") },
  { id: "atkinson", name: "Atkinson", hint: "Viegli salasāms", family: `"Atkinson Hyperlegible Next Variable", ${FALLBACK}`, load: () => import("@fontsource-variable/atkinson-hyperlegible-next/index.css") },
  { id: "literata", name: "Literata", hint: "Kā grāmatā", family: `"Literata Variable", Georgia, serif`, load: () => import("@fontsource-variable/literata/index.css") },
  { id: "mono", name: "JetBrains Mono", hint: "Kā kodā", family: `"JetBrains Mono Variable", ui-monospace, monospace`, load: () => import("@fontsource-variable/jetbrains-mono/index.css") },
  { id: "playpen", name: "Playpen", hint: "Rokraksts", family: `"Playpen Sans Variable", ${FALLBACK}`, load: () => import("@fontsource-variable/playpen-sans/index.css") },
  { id: "system", name: "Ierīces", hint: "Kā citās lietotnēs", family: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
];

export const fontById = (id: string): Font => FONTS.find((f) => f.id === id) ?? FONTS[0];

/** Offline or a failed download: the fallback stays, and the next start tries again. */
export const loadFont = (f: Font) => void f.load?.().catch(() => {});
