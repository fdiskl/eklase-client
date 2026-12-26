import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import App, { preloadLegal } from "./app/App";
import { isLegalPath } from "./app/legalLinks";
import { preloadLanding } from "./app/Login";
import { startPage } from "./app/nav";
import { preloadChunk, preloadData } from "./app/preload";
import { getProfile, tokenFresh } from "./lib/api";
import { isParentUser } from "./lib/children";
import "./lib/install";
import { persistOptions } from "./lib/persist";
import { getDbConsent } from "./lib/privacy";
import { queryClient, userQuery } from "./lib/queries";
import { initTelegram } from "./lib/telegram";
import { initAppearance } from "./lib/theme";
import "./styles/app.css";

// Demo mode (`npm run dev:mock`): answer /api/* locally. The condition is a build-time constant, so a normal build
// drops the branch and the mock folder is never bundled.
if (import.meta.env.VITE_MOCK) {
  const { installMock } = await import("./mock");
  installMock();
  persistOptions.buster = "mock"; // never mix demo data into a real cached session, or the other way round
}

// Keep the app's own files on the device (sw/sw.js), so the next start doesn't wait for the network. Registered after
// load so it never competes with this start's requests. Production builds only (dev and mock serve sources).
if (import.meta.env.PROD && !import.meta.env.VITE_MOCK && "serviceWorker" in navigator) {
  addEventListener("load", () => void navigator.serviceWorker.register("/sw.js").catch(() => {}));
}

// Theme before anything paints.
initAppearance();

// Inside Telegram, load its SDK first (it may also change the starting path); on the website this returns at once.
await initTelegram();

// Download this page's code while App checks the session (/user), instead of after it.
const path = location.pathname === "/" ? startPage() : location.pathname;
// Wait a moment for it, so a stored copy draws the page straight away instead of through a placeholder.
await Promise.race([isLegalPath(path) ? preloadLegal() : preloadChunk(path), new Promise((r) => setTimeout(r, 100))]);
// Also the landing page shown when signed out (small; saves a flash of the bare form). Not needed with a good token.
if (!tokenFresh && !isLegalPath(path)) preloadLanding();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}
      // Show the restored data at once, but always check the session again: a stored /user proves nothing.
      onSuccess={() => {
        void queryClient.invalidateQueries({ queryKey: ["user"] });
        // With a good token the page's data needn't wait for /user either. Wait on first login until DB consent is answered, and for a parent who has yet to pick a child.
        if (tokenFresh && getDbConsent().decided && !(isParentUser(queryClient.getQueryData(userQuery.queryKey)) && !getProfile())) void preloadData(queryClient, path);
      }}
    >
      <TooltipProvider>
        <App />
      </TooltipProvider>
      <Toaster />
    </PersistQueryClientProvider>
  </StrictMode>,
);
