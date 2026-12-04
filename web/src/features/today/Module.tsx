import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMedia } from "@/lib/useMedia";
import { HEADING_RULE } from "../../ui/Page";

/**
 * A titled block on Today: heading on a rule, no box.
 * `collapsible` blocks start folded to just the heading on phones; the heading toggles them.
 */
export function Module({ title, count, nav, action, collapsible, children }: { title: string; count?: ReactNode; /** Controls before the heading, e.g. arrows. */ nav?: ReactNode; action?: { to: string; label: string }; collapsible?: boolean; children: ReactNode }) {
  const wide = useMedia("(min-width: 900px)");
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const folds = collapsible && !wide;
  const open = !folds || expanded;
  return (
    <section className={folds && !open ? "mb-6" : "mb-10"}>
      <header className={cn("flex items-baseline gap-2 pb-2", HEADING_RULE)}>
        {nav && <div className="-my-2 -ml-2.5 flex items-center self-center">{nav}</div>}
        {folds ? (
          <h2 className="min-w-0 flex-1 font-semibold">
            <button type="button" aria-expanded={open} aria-controls={id} className="-my-2 flex w-full items-baseline gap-2 py-2 text-left" onClick={() => setExpanded((x) => !x)}>
              <span>{title}</span>
              {count && <span className="text-sm font-normal text-muted-foreground">{count}</span>}
              <ChevronDown aria-hidden size={18} className={cn("ml-auto self-center text-muted-foreground transition-transform", open && "rotate-180")} />
            </button>
          </h2>
        ) : (
          <>
            <h2 className="font-semibold">{title}</h2>
            {count && <span className="text-sm text-muted-foreground">{count}</span>}
          </>
        )}
        {action && (
          <Link to={action.to} className={cn("-my-1 py-1 text-sm font-semibold text-primary hover:underline", !folds && "ml-auto")}>
            {action.label}
          </Link>
        )}
      </header>
      <div id={id} hidden={!open}>
        {children}
      </div>
    </section>
  );
}

export const LIST = "divide-y";
/** A list row that opens something. */
export const ROW = "-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-accent";
