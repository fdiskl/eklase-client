import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiError } from "../lib/api";
import s from "./States.module.css";

/** Placeholder lines while loading. */
export function Loading({ lines = 5 }: { lines?: number }) {
  return (
    <div className={s.loading} aria-busy="true" aria-label="Ielādē">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className={s.line} style={{ width: `${92 - ((i * 23) % 40)}%` }} />
      ))}
    </div>
  );
}

/** Empty state: say what's missing and, if useful, what to do. */
export function Empty({ title, hint, children }: { title: string; hint?: ReactNode; children?: ReactNode }) {
  return (
    <div className={s.empty}>
      <p className={s.emptyTitle}>{title}</p>
      {hint && <p className={s.hint}>{hint}</p>}
      {children}
    </div>
  );
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.type === "PremiumSubscriptionRequired") return "Šī sadaļa pieejama tikai ar E-klases Pluss abonementu.";
    if (err.status === 403) return "Šī sadaļa tavam profilam nav pieejama.";
    if (err.status >= 500) return "E-klases serveris neatbild. Mēģini vēlreiz pēc brīža.";
    return err.message;
  }
  if (err instanceof TypeError) return "Nav savienojuma ar internetu.";
  return "Neizdevās ielādēt datus.";
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className={s.error} role="alert">
      <p>{errorMessage(error)}</p>
      {retry && (
        <button type="button" className={s.retry} onClick={retry}>
          Mēģināt vēlreiz
        </button>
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
