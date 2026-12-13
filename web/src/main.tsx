import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import App from "./app/App";
import { preloadChunk } from "./app/preload";
import { persistOptions } from "./lib/persist";
import { queryClient } from "./lib/queries";
import { initTelegram } from "./lib/telegram";
import { initAppearance } from "./lib/theme";
import "./styles/app.css";

// Theme before anything paints.
initAppearance();

// Inside Telegram, load its SDK first (it may also change the starting path); on the website this returns at once.
await initTelegram();

// Download this page's code while App checks the session (/user), instead of after it.
void preloadChunk(location.pathname);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}
      // Show the restored data at once, but always check the session again: a stored /user proves nothing.
      onSuccess={() => queryClient.invalidateQueries({ queryKey: ["user"] })}
    >
      <TooltipProvider>
        <App />
      </TooltipProvider>
      <Toaster />
    </PersistQueryClientProvider>
  </StrictMode>,
);
