// Telegram Mini App support. The same build runs as a website and inside Telegram (opened from a bot's menu button
// or a t.me/<bot>/<app> link). In Telegram the SDK is loaded first, and the app then hands Telegram its colours, back
// button, links and downloads. Outside Telegram nothing here does anything and the SDK is never downloaded.
// SDK reference: https://core.telegram.org/bots/webapps

interface BackButton {
  show(): void;
  hide(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
}

interface WebApp {
  initData: string;
  version: string;
  platform: string;
  initDataUnsafe: { start_param?: string };
  ready(): void;
  expand(): void;
  isVersionAtLeast(v: string): boolean;
  disableVerticalSwipes?(): void;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  setBottomBarColor?(color: string): void;
  openLink(url: string, options?: { try_instant_view?: boolean }): void;
  downloadFile?(params: { url: string; file_name: string }, cb?: (accepted: boolean) => void): void;
  BackButton: BackButton;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: WebApp };
  }
}

const SDK = "https://telegram.org/js/telegram-web-app.js";
const FLAG = "ek.tg";

/** Telegram opens a Mini App with #tgWebAppData=… (or tgWebAppVersion…) in the URL; a reload keeps our flag. */
function launchedInTelegram(): boolean {
  if (/[#&?]tgWebApp/.test(location.hash + location.search)) {
    sessionStorage.setItem(FLAG, "1");
    return true;
  }
  return sessionStorage.getItem(FLAG) === "1";
}

/** The Telegram WebApp object, or null on the plain website. Set by `initTelegram()`. */
export let tg: WebApp | null = null;
export const inTelegram = () => tg !== null;

/** Headers for our own API: inside Telegram the session cookies must also work in Telegram Web's iframe. */
export const embedHeaders = (): Record<string, string> => (tg ? { "x-embed": "1" } : {});

function loadScript(src: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const s = Object.assign(document.createElement("script"), { src, async: true });
    const done = () => resolve();
    s.onload = s.onerror = done;
    setTimeout(done, timeoutMs); // Telegram's CDN unreachable: start as a plain website rather than hang.
    document.head.appendChild(s);
  });
}

/** Paths a t.me/<bot>/<app>?startapp=<x> link may open. */
const START_PATHS = new Set(["diary", "grades", "tests", "attendance", "mail", "profile", "more"]);

/**
 * Call once before rendering. Resolves quickly on the plain website. Inside Telegram it loads the SDK, removes the
 * launch data from the URL (the SDK keeps it), and turns `startapp=mail` into /mail.
 */
export async function initTelegram(): Promise<void> {
  if (!launchedInTelegram()) return;
  await loadScript(SDK, 4000);
  const w = window.Telegram?.WebApp;
  if (!w || w.platform === "unknown") return;
  tg = w;
  document.documentElement.dataset.telegram = w.platform;

  const start = w.initDataUnsafe.start_param;
  const path = start && START_PATHS.has(start) && location.pathname === "/" ? `/${start}` : location.pathname;
  if (/tgWebApp/.test(location.hash) || path !== location.pathname) history.replaceState(null, "", path + location.search);

  w.ready();
  w.expand();
  // Scrolling a page down must not swipe the whole app closed (Bot API 7.7).
  if (w.isVersionAtLeast("7.7")) w.disableVerticalSwipes?.();
  syncColors();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncColors);
  document.addEventListener("click", interceptLinks, true);
}

/** Paint Telegram's header and surroundings with our own paper colour, so the app looks like one surface. */
function syncColors() {
  if (!tg) return;
  const css = getComputedStyle(document.documentElement);
  const paper = css.getPropertyValue("--paper").trim();
  const sheet = css.getPropertyValue("--sheet").trim();
  if (!/^#[0-9a-f]{6}$/i.test(paper)) return;
  try {
    tg.setHeaderColor(paper);
    tg.setBackgroundColor(paper);
    if (tg.isVersionAtLeast("7.10") && /^#[0-9a-f]{6}$/i.test(sheet)) tg.setBottomBarColor?.(sheet);
  } catch {
    /* an older client that refuses a method: keep its colours */
  }
}

/** Links to other sites open in Telegram's browser; a webview would otherwise replace the app or do nothing. */
function interceptLinks(e: MouseEvent) {
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a || e.defaultPrevented) return;
  const url = new URL(a.href, location.href);
  if (url.origin === location.origin || !/^https?:$/.test(url.protocol)) return;
  e.preventDefault();
  openExternal(url.toString());
}

export function openExternal(url: string) {
  if (tg) tg.openLink(url);
  else window.open(url, "_blank", "noopener");
}

/** Telegram can save files itself (Bot API 8.0); a blob link with `download` does nothing in its webviews. */
export const canDownloadFiles = () => !!tg?.downloadFile && tg.isVersionAtLeast("8.0");

/** Ask Telegram to download `url` (which it fetches without our cookies). False if the user declined. */
export function telegramDownload(url: string, name: string): Promise<boolean> {
  return new Promise((resolve) => tg!.downloadFile!({ url: new URL(url, location.href).toString(), file_name: name }, (ok) => resolve(ok)));
}
