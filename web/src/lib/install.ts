// Installing the app to the home screen. Chromium fires `beforeinstallprompt` once, early: main.tsx imports this file so
// the event is caught and kept for the button in Profile. Safari and Firefox have no prompt, only their own menus.
import { useSyncExternalStore } from "react";
import { inTelegram } from "./telegram";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let event: InstallEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  event = e as InstallEvent;
  changed();
});
addEventListener("appinstalled", () => {
  installed = true;
  event = null;
  changed();
});

const standalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** "ready": the browser can ask now. "manual": only through its own menu. "none": already installed, or inside Telegram. */
export type InstallState = "ready" | "manual" | "none";
const state = (): InstallState => (installed || standalone() || inTelegram() ? "none" : event ? "ready" : "manual");

export const useInstallState = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), state);

/** Show the browser's own install question. An event works once, so it's dropped afterwards. */
export async function install() {
  const e = event;
  if (!e) return;
  await e.prompt();
  await e.userChoice;
  event = null;
  changed();
}

/** iPads report themselves as Macs, but Macs have no touch screen. */
export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
