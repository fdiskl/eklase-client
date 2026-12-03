import type { ReactNode } from "react";
import { Link } from "react-router-dom";

/** A titled block on Today: heading on a rule, no box. */
export function Module({ title, count, nav, action, children }: { title: string; count?: ReactNode; /** Controls before the heading, e.g. arrows. */ nav?: ReactNode; action?: { to: string; label: string }; children: ReactNode }) {
  return (
    <section className="mb-10">
      <header className="flex items-baseline gap-2 border-b-2 border-foreground/80 pb-2">
        {nav && <div className="-my-2 -ml-2.5 flex items-center self-center">{nav}</div>}
        <h2 className="font-semibold">{title}</h2>
        {count && <span className="text-sm text-muted-foreground">{count}</span>}
        {action && (
          <Link to={action.to} className="-my-1 ml-auto py-1 text-sm font-semibold text-primary hover:underline">
            {action.label}
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

export const LIST = "divide-y";
/** A list row that opens something. */
export const ROW = "-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-accent";
