// Build-time (VITE_*) and optional standalone-server runtime (window.__EK_CONFIG__) feature flags.

export interface RuntimeConfig {
  disableLanding?: boolean;
  telegramBot?: string;
  contactUrl?: string;
}

declare global {
  interface Window {
    __EK_CONFIG__?: RuntimeConfig;
  }
}

const isTrue = (v: unknown) => v === true || v === "1" || v === "true";

function runtime(): RuntimeConfig | undefined {
  return typeof window !== "undefined" ? window.__EK_CONFIG__ : undefined;
}

/** True when the marketing landing page is disabled and signed-out visitors go straight to the sign-in form. */
export const isLandingDisabled = (): boolean =>
  isTrue(import.meta.env.VITE_DISABLE_LANDING) || isTrue(runtime()?.disableLanding);

/** Where the privacy policy and terms send questions: the project's issues unless this instance names its own. */
export const contactUrl = (): string =>
  (runtime()?.contactUrl ?? import.meta.env.VITE_CONTACT_URL ?? "").trim() || "https://github.com/fdiskl/eklase-client/issues";

/** Optional Telegram bot username (without leading @) linked from the landing page, e.g. "myeklasebot". */
export const telegramBot = (): string =>
  (runtime()?.telegramBot ?? import.meta.env.VITE_TELEGRAM_BOT ?? "").trim().replace(/^@/, "");
