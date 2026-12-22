// What the user calls themselves and the app: a nickname and an avatar emoji shown instead of the name from E-klase, and
// the app's own title in the menu and the browser tab. Follows the account. Only this user sees any of it.
import { store } from "./store";

export interface Me {
  name: string;
  emoji: string;
  app: string;
}

const saved = store<Partial<Me>>("ek.me", {}, { sync: true });
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const clean = (v: Partial<Me> | null): Me => ({ name: str(v?.name, 40), emoji: str(v?.emoji, 32), app: str(v?.app, 24) });

export const useMe = (): Me => clean(saved.use());
export const setMe = (patch: Partial<Me>) => saved.set({ ...clean(saved.get()), ...patch });

/** The last whole character of what was typed (an emoji can be many code points), so a new one replaces the old. */
export function lastChar(s: string): string {
  const t = s.trim();
  if (!t) return "";
  if (typeof Intl.Segmenter !== "function") return [...t].at(-1) ?? "";
  return [...new Intl.Segmenter("lv", { granularity: "grapheme" }).segment(t)].at(-1)?.segment ?? "";
}
