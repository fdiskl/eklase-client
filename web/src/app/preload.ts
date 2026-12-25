// Preloading: each page's code and the data it shows first, so switching pages is instant.
//
// - Boot: the current page's code downloads while /user is checked (main.tsx), and its data is fetched as soon as
//   /user succeeds (App). /user goes first on its own so an expired session is refreshed once, not by a burst of
//   parallel requests each trying to rotate the same refresh token.
// - Idle: then every page's code and the main pages' data, one page at a time (skipped on Save-Data / 2G).
// - Intent: hovering, focusing or touching a link to a page loads it right away (`intent`).
import type { QueryClient } from "@tanstack/react-query";
import type { ComponentType } from "react";
import { preloadable } from "../lib/preloadable";
export { intent } from "../lib/intent";

// Data modules are imported lazily to keep them out of the entry bundle. Each is part of its page's code, which is
// already downloading (or downloaded) whenever its data is wanted, so this adds no wait.
const attendance = () => import("../features/attendance/data");
const diary = () => import("../features/diary/data");
const grades = () => import("../features/grades/data");
const mail = () => import("../features/mail/queries");
const news = () => import("../features/news/data");
const tests = () => import("../features/tests/data");

const page = (load: () => Promise<{ default: ComponentType }>) => preloadable(() => load().then((m) => m.default));

interface Route {
  /** The page's code, as the component App.tsx renders. */
  page: ReturnType<typeof page>;
  /** What the page shows before any interaction. */
  data?: (qc: QueryClient) => Promise<unknown>;
}

export const ROUTES: Record<string, Route> = {
  "/": {
    page: page(() => import("../features/today")),
    // Weeks and tests for the lists, the summary for "Pēdējās atzīmes", attendance for "Ņem vērā".
    data: async (qc) => {
      const [d, g, a] = await Promise.all([diary(), grades(), attendance()]);
      return Promise.all([d.prefetchWeeks(qc), qc.prefetchQuery(g.summaryQuery), a.prefetchAttendance(qc)]);
    },
  },
  "/diary": { page: page(() => import("../features/diary")), data: async (qc) => (await diary()).prefetchWeeks(qc) },
  "/grades": { page: page(() => import("../features/grades")), data: async (qc) => (await grades()).prefetchGrades(qc) },
  "/mail": { page: page(() => import("../features/mail")), data: async (qc) => (await mail()).prefetchMail(qc) },
  "/tests": { page: page(() => import("../features/tests")), data: async (qc) => (await tests()).prefetchTests(qc) },
  "/attendance": { page: page(() => import("../features/attendance")), data: async (qc) => (await attendance()).prefetchAttendance(qc) },
  "/news": { page: page(() => import("../features/news")), data: async (qc) => (await news()).prefetchNews(qc) },
  "/profile": { page: page(() => import("../features/profile")) },
  "/more": { page: page(() => import("./More")) },
};

/** Order the idle warm-up goes in: most visited first. */
const WARM_ORDER = ["/", "/grades", "/mail", "/diary", "/tests", "/attendance", "/news"];

function routeOf(path: string): Route | undefined {
  if (path === "/" || path === "") return ROUTES["/"];
  const key = Object.keys(ROUTES).find((k) => k !== "/" && (path === k || path.startsWith(`${k}/`) || path.startsWith(`${k}?`)));
  return key ? ROUTES[key] : undefined;
}

const quiet = (p: Promise<unknown> | undefined) => p?.catch(() => {});

/** Start downloading a page's code. Safe to call repeatedly. */
export const preloadChunk = (path: string) => quiet(routeOf(path)?.page.preload());

/** Fetch a page's first-screen data unless it's already fresh in the cache. Never throws. */
export const preloadData = (qc: QueryClient, path: string) => quiet(routeOf(path)?.data?.(qc));

/** Code and data for a page, e.g. on hover over a link to it. */
export function preloadRoute(qc: QueryClient, path: string) {
  void preloadChunk(path);
  void preloadData(qc, path);
}

function constrained(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!c && (c.saveData === true || /2g/.test(c.effectiveType ?? ""));
}

const idle = (fn: () => void) =>
  "requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 1200);

let warming: Promise<void> | null = null;

/** After the current page has what it needs: every page's code, then the main pages' data, one at a time. */
export function warmUp(qc: QueryClient, current: string) {
  if (warming) return warming;
  warming = (async () => {
    await preloadData(qc, current);
    await new Promise<void>((r) => idle(() => r()));
    await Promise.all(Object.keys(ROUTES).map(preloadChunk));
    if (constrained()) return;
    for (const path of WARM_ORDER) {
      if (routeOf(path) === routeOf(current)) continue;
      await preloadData(qc, path);
    }
  })().finally(() => {
    warming = null;
  });
  return warming;
}
