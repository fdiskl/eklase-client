import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMedia } from "@/lib/useMedia";
import { HEADING_RULE } from "../../ui/Page";
import { useBlockFrame } from "./layout/context";

/** Makes a short link or button 44px to the finger without moving anything. */
const HIT = "relative after:absolute after:-inset-x-3 after:top-1/2 after:h-11 after:-translate-y-1/2";

/** The expander under a list cut short: "Rādīt visus 18", then "Rādīt mazāk". */
export function ShowMore({ open, onToggle, label }: { open: boolean; onToggle: () => void; label: string }) {
  return (
    <button type="button" aria-expanded={open} className="-mx-2 flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-primary hover:bg-accent" onClick={onToggle}>
      {open ? "Rādīt mazāk" : label}
    </button>
  );
}

/**
 * A titled block on Today: heading on a rule, no box (or a card, or no heading: the block's frame setting).
 * `collapsible` blocks start folded to just the heading on phones; the heading toggles them. On the board the user can
 * rename the block and turn folding off.
 */
export function Module({ title, count, nav, action, collapsible, children }: { title: string; count?: ReactNode; /** Controls before the heading, e.g. arrows. */ nav?: ReactNode; action?: { to: string; label: string }; collapsible?: boolean; children: ReactNode }) {
  const wide = useMedia("(min-width: 900px)");
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const frame = useBlockFrame();
  const kind = frame?.block.frame ?? "rule";
  const heading = frame?.block.title?.trim() || title;
  const canFold = frame ? frame.foldable && (frame.block.fold ?? collapsible) : collapsible;
  const folds = !!canFold && !wide && !frame?.editing && kind !== "bare";
  const open = !folds || expanded;

  const header =
    kind === "bare" ? null : (
      <header className={cn("@container flex items-baseline gap-2", kind === "rule" ? cn("pb-2", HEADING_RULE) : "pb-1")}>
        {nav && <div className="-my-2 -ml-2.5 flex items-center self-center">{nav}</div>}
        {folds ? (
          <h2 className="min-w-0 flex-1 font-semibold">
            <button type="button" aria-expanded={open} aria-controls={id} className={cn("-my-2 flex w-full items-baseline gap-2 py-2 text-left", HIT)} onClick={() => setExpanded((x) => !x)}>
              <span>{heading}</span>
              {count && <span className="text-sm font-normal text-muted-foreground [&_mark]:whitespace-nowrap">{count}</span>}
              <ChevronDown aria-hidden size={18} className={cn("ml-auto self-center text-muted-foreground transition-transform", open && "rotate-180")} />
            </button>
          </h2>
        ) : (
          <>
            <h2 className="font-semibold">{heading}</h2>
            {count && <span className="text-sm text-muted-foreground [&_mark]:whitespace-nowrap">{count}</span>}
          </>
        )}
        {action && (
          <Link to={action.to} className={cn("-my-1 py-1 text-sm font-semibold text-primary hover:underline", HIT, !folds && "ml-auto")}>
            {action.label}
          </Link>
        )}
      </header>
    );

  return (
    <section className={cn(kind === "card" && "rounded-xl bg-card p-4 ring-1 ring-border min-[600px]:px-5", !frame && (folds && !open ? "mb-6" : "mb-10"))}>
      {header}
      {kind === "bare" && nav && <div className="-ml-2.5 flex items-center">{nav}</div>}
      <div id={id} hidden={!open}>
        {children}
      </div>
    </section>
  );
}

/** What an empty block shows while the board is being arranged (it's hidden otherwise). */
export function EmptyBlock({ title, text }: { title: string; text: string }) {
  return (
    <Module title={title}>
      <p className="py-3 text-muted-foreground">{text}</p>
    </Module>
  );
}

export const LIST = "divide-y";
/** A list row that opens something. */
export const ROW = "-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-accent";
