import { FileViewer } from "../ui/FileViewer";
import { useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { NavLink, Outlet, ScrollRestoration, useLocation, useNavigate, type Location } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Search } from "lucide-react";
import { CalendarSync } from "../features/calendar/CalendarSync";
import { useFolderIds } from "../features/mail/queries";
import { currentChildren, isChild, isParentUser, profileKey, profilesQuery } from "../lib/children";
import { plural } from "../lib/format";
import { useMe } from "../lib/me";
import { useUser } from "../lib/queries";
import { ChildBar, RailChild, useSwitchProfile } from "./ChildMenu";
import { FocusWatcher } from "./FocusWatcher";
import { Avatar } from "../ui/Avatar";
import { icons } from "./icons";
import { isAt, NAV, useNav } from "./nav";
import { intent, preloadRoute } from "./preload";
import { bindings, useShortcutOverrides, useShortcuts } from "./shortcuts";
import { Keys, ShortcutsHelp } from "./ShortcutsHelp";
import { TelegramBack } from "./TelegramBack";
import { useLongPress } from "./useLongPress";

/**
 * One scroll position per section (/grades, /mail…), not per URL: opening a grade (?g=), a message (/mail/12) or
 * another week leaves the page where it is, while switching sections returns to where you left that one, or to the top.
 */
const scrollKey = (l: Location) => "/" + l.pathname.split("/")[1];

/** Tapping the link to the page you're already on scrolls it back to the top, as native tab bars do. */
function toTop(to: string, l: Location) {
  return (e: React.MouseEvent) => {
    if (l.pathname !== to || l.search || l.hash || window.scrollY === 0) return;
    e.preventDefault();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches || "still" in document.documentElement.dataset;
    window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
  };
}

const CommandPalette = lazy(() => import("./CommandPalette"));
const DockEditor = lazy(() => import("./DockEditor").then((m) => ({ default: m.DockEditor })));

/** Opens the palette from anywhere (Shell listens). */
export const openSearch = () => window.dispatchEvent(new Event("ek-search"));

/** A phone tab: the icon sits in a pill that fills in when the tab is the current page. */
const tab =
  "group relative flex flex-col items-center justify-center gap-1 rounded-[18px] flat:flex-row flat:gap-0.5 text-[11px] font-medium text-muted-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground focus-visible:-outline-offset-2";
const tabPill =
  "relative grid h-7 w-12 place-items-center rounded-full transition-colors duration-200 group-hover:bg-accent group-aria-[current=page]:bg-transparent group-aria-[current=page]:text-primary group-aria-[current=page]:[&_svg]:stroke-[2.3]";

export function Shell() {
  const user = useUser();
  const qc = useQueryClient();
  const location = useLocation();
  const { pathname } = location;
  const unread = useFolderIds("standardType_fmft_unread").data?.length ?? 0;
  const { visible, tabs, more, compact } = useNav();
  const moreActive = more.length > 0 && !tabs.some((n) => isAt(n, pathname));
  const me = useMe();
  const appName = me.app.trim() || APP_NAME;
  useEffect(() => {
    document.title = appName;
    return () => void (document.title = APP_NAME);
  }, [appName]);
  const u = user.data;
  const parent = isParentUser(u);
  const { go: switchTo, busy: switching } = useSwitchProfile();
  const navigate = useNavigate();
  const [help, setHelp] = useState(false);
  const tabIndex = moreActive ? tabs.length : tabs.findIndex((n) => isAt(n, pathname));
  const tabbar = useRef<HTMLElement>(null);
  const slider = useTabSlider(tabbar, tabIndex, tabs.map((n) => n.to).join());
  // Undefined until first opened; stays mounted after, so closing can animate.
  const [dock, setDock] = useState<boolean>();
  const hold = useLongPress(() => setDock(true));
  const [search, setSearch] = useState(false);
  const searchKey = bindings(useShortcutOverrides()).search;
  useEffect(() => {
    const open = () => setSearch(true);
    window.addEventListener("ek-search", open);
    return () => window.removeEventListener("ek-search", open);
  }, []);
  useShortcuts({
    ...Object.fromEntries(
      NAV.map((n) => [
        `go:${n.to}`,
        () => {
          preloadRoute(qc, n.to);
          navigate(n.to);
        },
      ]),
    ),
    help: () => setHelp(true),
    search: () => setSearch(true),
    "search.alt": () => setSearch(true),
  });

  return (
    <div className="flow-root min-h-dvh" style={compact ? ({ "--nav-w": "4.5rem" } as CSSProperties) : undefined}>
      <ScrollRestoration getKey={scrollKey} />
      <TelegramBack />
      <a href="#main" className="absolute top-2 -left-[999px] z-100 rounded-md bg-foreground px-3 py-2 text-background focus:left-2">
        Pāriet uz saturu
      </a>
      <nav className="fixed inset-y-0 left-0 z-20 hidden w-(--nav-w) flex-col overflow-y-auto bg-desk px-3 py-6 min-[900px]:flex" aria-label="Galvenā navigācija">
        <div className="flex items-center gap-2.5 px-3 text-lg font-bold tracking-[-0.02em]">
          <BrandMark letter={appName === APP_NAME ? undefined : appName.charAt(0)} className={cn("shrink-0", compact && "-mx-1")} />
          <span className={cn("min-w-0 truncate", compact && "sr-only")}>{appName}</span>
        </div>
        <RailChild compact={compact} />
        <button
          type="button"
          onClick={() => setSearch(true)}
          title={compact ? "Meklēt" : undefined}
          className={cn("mt-6 flex min-h-10 items-center gap-3 rounded-lg border bg-background px-3 text-[0.9375rem] text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:min-h-11", compact && "justify-center", parent && "mt-3")}
        >
          <Search aria-hidden size={18} />
          <span className={compact ? "sr-only" : "flex-1 text-left"}>Meklēt</span>
          {searchKey && !compact && <Keys combo={searchKey} className="[&_kbd]:h-5 [&_kbd]:min-w-5 [&_kbd]:text-[11px]" />}
        </button>
        <ul className="mt-4 grid gap-0.5">
          {visible.map((n) => (
            <li key={n.to}>
              <NavLink
                to={n.to}
                end={n.to === "/"}
                {...intent(() => preloadRoute(qc, n.to))}
                onClick={toTop(n.to, location)}
                title={compact ? n.label : undefined}
                className="relative flex min-h-10 items-center gap-3 rounded-lg px-3 text-[0.9375rem] font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground aria-[current=page]:bg-background aria-[current=page]:font-semibold aria-[current=page]:text-foreground aria-[current=page]:shadow-[0_1px_2px_rgb(0_0_0/0.06)] aria-[current=page]:ring-1 aria-[current=page]:ring-border aria-[current=page]:[&_svg]:text-primary pointer-coarse:min-h-11"
              >
                {icons[n.icon]}
                <span className={compact ? "sr-only" : "flex-1"}>{n.label}</span>
                {n.icon === "mail" && <Unread n={unread} className={cn(compact && "absolute top-0 right-0")} />}
              </NavLink>
            </li>
          ))}
        </ul>
        {/* A parent's children are at the top instead; the name here would be a child's. */}
        {u && !parent && (
          <NavLink to="/profile" {...intent(() => preloadRoute(qc, "/profile"))} title={compact ? "Profils" : undefined} className={cn("mt-auto flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-foreground/5", compact && "px-1.5")}>
            <Avatar first={u.firstName} last={u.lastName} className="size-9 bg-background text-sm font-semibold text-muted-foreground ring-1 ring-border" emojiClass="text-xl" />
            <span className={compact ? "sr-only" : "grid min-w-0 leading-tight"}>
              <span className="truncate text-sm font-semibold">
                {me.name.trim() || `${u.firstName} ${u.lastName}`}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {u.class.name} klase
              </span>
            </span>
          </NavLink>
        )}
      </nav>

      {/* The page: on desktop a sheet lying on the desk, inset from the rail and the window edges. */}
      <div className="page-sheet min-h-dvh bg-background pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[calc(var(--tabbar-h)+var(--tabbar-gap)+env(safe-area-inset-bottom)+8px)] pl-[env(safe-area-inset-left)] min-[900px]:my-2 min-[900px]:mr-2 min-[900px]:ml-(--nav-w) min-[900px]:min-h-[calc(100dvh-16px)] min-[900px]:overflow-clip min-[900px]:rounded-(--r-xl) min-[900px]:pb-0 min-[900px]:shadow-[0_1px_3px_rgb(0_0_0/0.05)] min-[900px]:ring-1 min-[900px]:ring-border">
        <ChildBar />
        {u?.isArchived && (
          <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-urgent px-4 py-2 text-sm text-urgent-foreground min-[900px]:px-8" role="status">
            <span>
              {parent && `${u.firstName}: `}
              {parent ? "tu" : "Tu"} skaties <b>{u.studyYear.name}</b> mācību gadu ({u.class.name}).
            </span>
            <Button
              size="sm"
              variant="ghost"
              disabled={switching}
              className="border border-current hover:bg-urgent-foreground/10 hover:text-urgent-foreground dark:hover:bg-urgent-foreground/10 pointer-coarse:h-11"
              onClick={() => {
                // Back to the current year of the same child; with several active schools, stay at the same one.
                void (async () => {
                  const all = await qc.fetchQuery(profilesQuery).catch(() => undefined);
                  const cur = currentChildren(all).filter((p) => isChild(p, u));
                  const back = cur.find((p) => (p.user.schoolName ?? "").trim() === u.school.name.trim()) ?? cur[0];
                  if (back) await switchTo(back.identity);
                  else toast.error("Neizdevās atrast šī gada profilu.");
                })();
              }}
            >
              Atgriezties uz šo gadu
            </Button>
          </div>
        )}
        {/* Focusable so "Pāriet uz saturu" moves keyboard focus here, not just the scroll position. */}
        <main id="main" tabIndex={-1} className="outline-none">
          <Outlet key={u && profileKey(u)} />
        </main>
      </div>

      <nav
        className="fixed inset-x-[max(10px,env(safe-area-inset-left))] bottom-[calc(var(--tabbar-gap)+env(safe-area-inset-bottom))] z-20 mx-auto grid h-(--tabbar-h) max-w-[520px] gap-1 rounded-[24px] bg-card/85 p-1 shadow-(--shadow-pop) ring-1 ring-border backdrop-blur-xl backdrop-saturate-150 select-none [-webkit-touch-callout:none] min-[900px]:hidden"
        aria-label="Galvenā navigācija"
        ref={tabbar}
        {...hold}
        onDragStart={(e) => e.preventDefault()}
        style={{ gridTemplateColumns: `repeat(${tabs.length + (more.length ? 1 : 0)}, minmax(0, 1fr))` }}
      >
        <span ref={slider} aria-hidden className="pointer-events-none absolute top-0 left-0 h-7 w-12 rounded-full bg-primary/12 opacity-0 transition-transform duration-300 ease-[cubic-bezier(0.3,0.9,0.3,1)] motion-reduce:transition-none" />
        {tabs.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === "/"} className={tab} {...intent(() => preloadRoute(qc, n.to))} onClick={toTop(n.to, location)}>
            <span className={tabPill} data-tab-pill>
              {icons[n.icon]}
              {n.icon === "mail" && <Unread n={unread} className="absolute -top-0.5 left-1/2 ml-2 ring-2 ring-card" />}
            </span>
            <span>{n.short ?? n.label}</span>
          </NavLink>
        ))}
        {more.length > 0 && <NavLink to="/more" {...intent(() => preloadRoute(qc, "/more"))} onClick={toTop("/more", location)} className={cn(tab, moreActive && "font-semibold text-foreground")}>
          <span className={cn(tabPill, moreActive && "bg-transparent text-primary [&_svg]:stroke-[2.3]")} data-tab-pill>{icons.more}</span>
          <span>Vairāk</span>
        </NavLink>}
      </nav>
      {search && (
        <Suspense fallback={null}>
          <CommandPalette onClose={() => setSearch(false)} />
        </Suspense>
      )}
      {dock !== undefined && (
        <Suspense fallback={null}>
          <DockEditor open={dock} onClose={() => setDock(false)} />
        </Suspense>
      )}
      <ShortcutsHelp open={help} onClose={() => setHelp(false)} />
      <FocusWatcher />
      {u && !u.isArchived && <CalendarSync key={profileKey(u)} />}
      <FileViewer />
    </div>
  );
}

/**
 * The phone tab bar's highlight is one pill that slides from the old tab to the new one. It jumps into place on
 * first paint and on resize, and only glides on a tab change. Returns the ref for the pill element.
 */
function useTabSlider(bar: React.RefObject<HTMLElement | null>, index: number, order: string) {
  const pill = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  useLayoutEffect(() => {
    const place = (animate: boolean) => {
      const p = pill.current;
      const nav = bar.current;
      if (!p || !nav) return;
      const el = nav.querySelectorAll<HTMLElement>("[data-tab-pill]")[index];
      p.style.opacity = el ? "1" : "0";
      if (!el) return;
      const a = el.getBoundingClientRect();
      const b = nav.getBoundingClientRect();
      p.style.transitionDuration = animate ? "" : "0s";
      p.style.transform = `translate(${a.left - b.left - nav.clientLeft}px, ${a.top - b.top - nav.clientTop}px)`;
    };
    place(placed.current);
    placed.current = true;
    const ro = new ResizeObserver(() => place(false));
    if (bar.current) ro.observe(bar.current);
    return () => ro.disconnect();
  }, [bar, index, order]);
  return pill;
}

/** The app's own name. Not "E-klase": this is an unofficial client for it. Also in index.html's <title>. */
export const APP_NAME = "Noteklase";
export const GITHUB_URL = "https://github.com/fdiskl/eklase-client";

export function BrandMark({ className, letter = "n" }: { className?: string; letter?: string }) {
  return (
    <span className={cn("grid size-8 place-items-center rounded-[9px] bg-primary text-lg leading-none font-extrabold text-primary-foreground", className)} aria-hidden>
      {letter}
    </span>
  );
}

/** Unread-mail count on "Pasts"; nothing while it's zero, loading or unavailable. */
function Unread({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  return (
    <span className={cn("grid h-[18px] min-w-[18px] place-items-center rounded-full bg-urgent px-1 text-[11px] leading-none font-bold text-urgent-foreground tabular-nums", className)}>
      <span aria-hidden>{n > 99 ? "99+" : n}</span>
      <span className="sr-only">{plural(n, "nelasīta vēstule", "nelasītas vēstules")}</span>
    </span>
  );
}
