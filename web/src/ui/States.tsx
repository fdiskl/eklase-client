import type { UseQueryResult } from "@tanstack/react-query";
import { CircleAlert, Loader2, NotebookText } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, isPremiumError } from "../lib/api";
import { Button } from "./Controls";

/** Placeholder rows while loading. */
export function Loading({ lines = 5 }: { lines?: number }) {
  return (
    <div className="grid gap-4 py-3" role="status" aria-busy="true" aria-label="Ielādē">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className="h-4 bg-muted" style={{ width: `${92 - ((i * 23) % 40)}%` }} />
      ))}
    </div>
  );
}

/** Empty state: say what's missing and, if useful, what to do. */
export function Empty({ title, hint, children }: { title: string; hint?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1 px-4 py-10 text-center">
      <span className="mb-2 grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground" aria-hidden>
        <NotebookText size={20} strokeWidth={1.75} />
      </span>
      <p className="font-semibold">{title}</p>
      {hint && <p className="max-w-[46ch] text-sm text-balance text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (isPremiumError(err)) return "E-klase to rāda tikai ar Ģimenes komplektu, un šim kontam tā nav.";
    if (err.status === 403) return "Šī sadaļa tavam profilam nav pieejama.";
    if (err.status >= 500) return "E-klases serveris neatbild. Mēģini vēlreiz pēc brīža.";
    return err.message;
  }
  if (err instanceof TypeError) return "Nav savienojuma ar internetu.";
  return "Neizdevās ielādēt datus.";
}

/** `retry` may return a promise (e.g. `() => q.refetch()`); the button then shows it's working until that settles. */
export function ErrorState({ error, retry }: { error: unknown; retry?: () => unknown }) {
  // A failed query stays in its error state while it refetches, so without this the tap looks ignored.
  const [busy, setBusy] = useState(false);
  const onRetry = () => {
    if (busy) return;
    const r = retry?.();
    if (r instanceof Promise) {
      setBusy(true);
      r.catch(() => {}).finally(() => setBusy(false));
    }
  };
  return (
    <div className="my-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-destructive/8 px-4 py-3" role="alert">
      <CircleAlert aria-hidden size={18} className="shrink-0 text-destructive" />
      <p className="min-w-0 flex-1 basis-52">{errorMessage(error)}</p>
      {retry && (
        // aria-disabled, not disabled: a disabled button would drop keyboard focus to <body> mid-retry.
        <Button onClick={onRetry} aria-disabled={busy} aria-busy={busy} className="pointer-coarse:h-11 aria-disabled:opacity-60">
          {busy && <Loader2 aria-hidden className="animate-spin" />}
          {busy ? "Ielādē…" : "Mēģināt vēlreiz"}
        </Button>
      )}
    </div>
  );
}

/** Render a query: loading → error → data. */
export function Query<T>({ q, children, lines }: { q: UseQueryResult<T>; children: (data: T) => ReactNode; lines?: number }) {
  if (q.isPending) return <Loading lines={lines} />;
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  return <>{children(q.data)}</>;
}
