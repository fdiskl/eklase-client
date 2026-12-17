import { FileViewer } from "../ui/FileViewer";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { NavLink, Outlet, ScrollRestoration, useLocation, useNavigate, type Location } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useFolderIds } from "../features/mail/queries";
import { ek, setProfile } from "../lib/api";
import type { ProfilesByYear } from "../features/profile/types";
import { plural } from "../lib/format";
import { useUser } from "../lib/queries";
import { icons } from "./icons";
import { NAV } from "./nav";
import { intent, preloadRoute } from "./preload";
import { useShortcuts } from "./shortcuts";
import { ShortcutsHelp } from "./ShortcutsHelp";
import { TelegramBack } from "./TelegramBack";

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
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
  };
}

const tab =
  "relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground hover:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-primary aria-[current=page]:[&_svg]:stroke-[2.3] focus-visible:-outline-offset-2";

export function Shell() {
  const user = useUser();
  const qc = useQueryClient();
  const location = useLocation();
  const { pathname } = location;
  const unread = useFolderIds("standardType_fmft_unread").data?.length ?? 0;
  const moreActive = !NAV.some((n) => n.tab && (n.to === "/" ? pathname === "/" : pathname.startsWith(n.to)));
  const u = user.data;
  const navigate = useNavigate();
  const [help, setHelp] = useState(false);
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
  });

  return (
    <div className="min-h-dvh">
      <ScrollRestoration getKey={scrollKey} />
      <TelegramBack />
      <a href="#main" className="absolute top-2 -left-[999px] z-100 rounded-md bg-foreground px-3 py-2 text-background focus:left-2">
        Pāriet uz saturu
      </a>
      <nav className="fixed inset-y-0 left-0 z-20 hidden w-(--nav-w) flex-col overflow-y-auto border-r bg-card px-3 py-6 min-[900px]:flex" aria-label="Galvenā navigācija">
        <div className="flex items-center gap-2.5 px-3 text-lg font-bold">
          <BrandMark />
          <span>{APP_NAME}</span>
        </div>
        <ul className="mt-7 grid gap-0.5">
          {NAV.map((n) => (
            <li key={n.to}>
              <NavLink
                to={n.to}
                end={n.to === "/"}
                {...intent(() => preloadRoute(qc, n.to))}
                onClick={toTop(n.to, location)}
                className="flex min-h-10 items-center gap-3 rounded-md px-3 text-[0.9375rem] font-medium text-muted-foreground hover:bg-accent hover:text-foreground aria-[current=page]:bg-primary/8 aria-[current=page]:font-semibold aria-[current=page]:text-primary pointer-coarse:min-h-11"
              >
                {icons[n.icon]}
                <span className="flex-1">{n.label}</span>
                {n.icon === "mail" && <Unread n={unread} />}
              </NavLink>
            </li>
          ))}
        </ul>
        {u && (
          <NavLink to="/profile" {...intent(() => preloadRoute(qc, "/profile"))} className="mt-auto flex items-center gap-3 rounded-md px-3 py-2.5 hover:bg-accent">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold text-muted-foreground" aria-hidden>
              {u.firstName.charAt(0)}
              {u.lastName.charAt(0)}
            </span>
            <span className="grid min-w-0 leading-tight">
              <span className="truncate text-sm font-semibold">
                {u.firstName} {u.lastName}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {u.class.name}, {u.studyYear.name}
              </span>
            </span>
          </NavLink>
        )}
      </nav>

      <div className="pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] min-[900px]:ml-(--nav-w) min-[900px]:min-h-dvh min-[900px]:pb-0">
        {u?.isArchived && (
          <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-urgent px-4 py-2 text-sm text-urgent-foreground min-[900px]:px-8" role="status">
            <span>
              Tu skaties <b>{u.studyYear.name}</b> mācību gadu ({u.class.name}).
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="border border-current hover:bg-urgent-foreground/10 hover:text-urgent-foreground dark:hover:bg-urgent-foreground/10 pointer-coarse:h-11"
              onClick={() => {
                // Back to the current year; with several active schools, stay at the same school.
                void (async () => {
                  try {
                    const all = await qc.fetchQuery({ queryKey: ["profile", "by-year"], queryFn: () => ek<ProfilesByYear>("/user/profiles/by-year"), staleTime: 10 * 60_000 });
                    const cur = (all.studyYears ?? []).filter((y) => y.isCurrent).flatMap((y) => y.profiles ?? []);
                    const same = cur.find((p) => (p.user.schoolName ?? "").trim() === u.school.name.trim());
                    setProfile((same ?? cur[0])?.identity ?? null);
                  } catch {
                    setProfile(null);
                  }
                  qc.resetQueries();
                })();
              }}
            >
              Atgriezties uz šo gadu
            </Button>
          </div>
        )}
        {/* Focusable so "Pāriet uz saturu" moves keyboard focus here, not just the scroll position. */}
        <main id="main" tabIndex={-1} className="outline-none">
          <Outlet />
        </main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-20 grid h-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))] grid-cols-5 border-t bg-card/95 pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] backdrop-blur-md min-[900px]:hidden"
        aria-label="Galvenā navigācija"
      >
        {NAV.filter((n) => n.tab).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === "/"} className={tab} {...intent(() => preloadRoute(qc, n.to))} onClick={toTop(n.to, location)}>
            {icons[n.icon]}
            <span>{n.short ?? n.label}</span>
            {n.icon === "mail" && <Unread n={unread} className="absolute top-1.5 left-1/2 ml-1.5 ring-2 ring-card" />}
          </NavLink>
        ))}
        <NavLink to="/more" {...intent(() => preloadRoute(qc, "/more"))} onClick={toTop("/more", location)} className={cn(tab, moreActive && "font-semibold text-primary [&_svg]:stroke-[2.3]")}>
          {icons.more}
          <span>Vairāk</span>
        </NavLink>
      </nav>
      <ShortcutsHelp open={help} onClose={() => setHelp(false)} />
      <FileViewer />
    </div>
  );
}

/** The app's own name. Not "E-klase": this is an unofficial client for it. Also in index.html's <title>. */
export const APP_NAME = "Noteklase";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-8 place-items-center rounded-[9px] bg-primary text-lg leading-none font-extrabold text-primary-foreground", className)} aria-hidden>
      n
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
