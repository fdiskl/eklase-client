// The app's sections, and how the user arranged them (Profils › Izvēlne; follows the account).
import { store } from "../lib/store";
import { icons } from "./icons";

export interface NavItem {
  to: string;
  label: string;
  short?: string;
  icon: keyof typeof icons;
}

/** Every section, in the default order. */
export const NAV: NavItem[] = [
  { to: "/", label: "Šodien", icon: "today" },
  { to: "/diary", label: "Dienasgrāmata", short: "Nedēļa", icon: "diary" },
  { to: "/grades", label: "Atzīmes", icon: "grades" },
  { to: "/mail", label: "Pasts", icon: "mail" },
  { to: "/tests", label: "Pārbaudes darbi", short: "Pārbaudes", icon: "tests" },
  { to: "/attendance", label: "Kavējumi", icon: "attendance" },
  { to: "/profile", label: "Profils", icon: "profile" },
];

/** Can't be hidden: the settings live there. */
export const PINNED = "/profile";
const TABS = 4;

interface NavPrefs {
  order: string[];
  hidden: string[];
  /** The page the app opens on. */
  start: string;
  /** Desktop rail with icons only. */
  compact: boolean;
}

const saved = store<Partial<NavPrefs>>("ek.nav", {}, { sync: true });
export const setNav = (patch: Partial<NavPrefs>) => saved.set({ ...saved.get(), ...patch });
export const resetNav = () => saved.set({});

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const startOf = (p: Partial<NavPrefs> | null) => (NAV.some((n) => n.to === p?.start) ? p!.start! : "/");

/** The saved arrangement made safe: unknown sections are ignored, ones missing from it (added later) go last. */
export function useNav() {
  const p = saved.use();
  const order = list(p?.order);
  const at = (n: NavItem) => (order.includes(n.to) ? order.indexOf(n.to) : order.length + NAV.indexOf(n));
  const all = [...NAV].sort((a, b) => at(a) - at(b));
  const hidden = new Set(NAV.map((n) => n.to).filter((to) => to !== PINNED && list(p?.hidden).includes(to)));
  const start = startOf(p);
  const compact = p?.compact === true;
  return { all, visible: all.filter((n) => !hidden.has(n.to)), hidden, start, compact, changed: compact || start !== "/" || hidden.size > 0 || all.some((n, i) => n !== NAV[i]) };
}

/** Phone tab bar: the first four, the rest under "Vairāk"; five fit without it. */
export const splitTabs = (visible: NavItem[]) => (visible.length <= TABS + 1 ? { tabs: visible, more: [] } : { tabs: visible.slice(0, TABS), more: visible.slice(TABS) });

export const startPage = () => startOf(saved.get());
export const isAt = (n: NavItem, pathname: string) => (n.to === "/" ? pathname === "/" : pathname.startsWith(n.to));
