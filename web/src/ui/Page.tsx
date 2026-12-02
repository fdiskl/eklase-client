import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Standard page frame: title row + content. Keep titles short and plain ("Atzīmes", "Pasts"). */
export function Page({ title, subtitle, actions, wide, children }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; /** Use the full window width (timetable, mail). */ wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn("mx-auto w-full px-4 pt-6 pb-12 min-[900px]:px-8 min-[900px]:pt-8 min-[900px]:pb-16", !wide && "max-w-(--content-w)")}>
      <header className="mb-6 flex items-end justify-between gap-4">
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

/** A titled block within a page. The heading sits on a ruled line. */
export function Section({ title, aside, children }: { title: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-8 first-of-type:mt-0">
      <div className="mb-1 flex items-baseline justify-between gap-3 pb-2">
        <h2>{title}</h2>
        {aside && <div className="text-sm text-muted-foreground">{aside}</div>}
      </div>
      {children}
    </section>
  );
}
