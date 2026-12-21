import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Standard page frame: title row + content. Keep titles short and plain ("Atzīmes", "Pasts"). */
export function Page({ title, subtitle, actions, wide, children }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; /** Use the full window width (timetable, mail). */ wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn("mx-auto w-full px-4 pt-4 pb-12 min-[900px]:px-8 min-[900px]:pt-7 min-[900px]:pb-16", !wide && "max-w-(--content-w)")}>
      {/* The title row is at least a touch target tall and top-aligned, so the title sits at the same height on every
          page. Actions stay beside it, wrapping under only when the title's longest word leaves no room. */}
      <header className="mb-5 flex flex-wrap items-start gap-x-3 gap-y-2 min-[900px]:mb-6">
        <div className="flex-[1_1_0%]">
          <h1 className="min-h-11 content-center">{title}</h1>
          {subtitle && <p className="mt-1 text-muted-foreground">{subtitle}</p>}
        </div>
        {actions && <div className="ml-auto flex min-h-11 shrink-0 items-center gap-2">{actions}</div>}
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
