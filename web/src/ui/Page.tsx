import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Standard page frame: title row + content. Keep titles short and plain ("Atzīmes", "Pasts"). */
export function Page({ title, subtitle, actions, wide, children }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; /** Use the full window width (timetable, mail). */ wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn("mx-auto w-full px-4 pt-6 pb-12 min-[900px]:px-8 min-[900px]:pt-8 min-[900px]:pb-16", !wide && "max-w-(--content-w)")}>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1>{title}</h1>
          {subtitle && <p className="mt-1 text-muted-foreground">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

/** The exercise-book rule under a block heading (Today's modules, page sections). Softer in dark mode, where light ink on navy glares. */
export const HEADING_RULE = "border-b-2 border-foreground/80 dark:border-foreground/40";

/**
 * A titled block within a page, the same shape as Today's modules: the heading sits on a ruled line, a muted count
 * beside it, `aside` at the right. Spacing between sections is the parent's job (grid gap).
 */
export function Section({ title, count, aside, children }: { title: ReactNode; count?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <header className={cn("mb-1 flex items-baseline gap-2 pb-2", HEADING_RULE)}>
        <h2 className="font-semibold">{title}</h2>
        {count != null && <span className="text-sm text-muted-foreground tabular-nums">{count}</span>}
        {aside && <div className="ml-auto text-sm text-muted-foreground">{aside}</div>}
      </header>
      {children}
    </section>
  );
}
