import { icons } from "./icons";

export interface NavItem {
  to: string;
  label: string;
  short?: string;
  icon: keyof typeof icons;
  /** Shown in the phone tab bar (others go under "Vairāk"). */
  tab?: boolean;
  /** Shown in the menus only when the school has put something there. */
  optional?: boolean;
  /** Default shortcut, when it isn't the place in this list. */
  key?: string;
}

export const NAV: NavItem[] = [
  { to: "/", label: "Šodien", icon: "today", tab: true },
  { to: "/diary", label: "Dienasgrāmata", short: "Nedēļa", icon: "diary", tab: true },
  { to: "/grades", label: "Atzīmes", icon: "grades", tab: true },
  { to: "/mail", label: "Pasts", icon: "mail", tab: true },
  { to: "/tests", label: "Pārbaudes darbi", icon: "tests" },
  { to: "/attendance", label: "Kavējumi", icon: "attendance" },
  { to: "/news", label: "Skolas ziņas", icon: "news", optional: true, key: "8" },
  { to: "/profile", label: "Profils", icon: "profile", key: "7" },
];
