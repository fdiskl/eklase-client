import { useState } from "react";
import { CircleHelp } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Scale } from "./data";
import { diffOf, fmtAvg, fmtDiff } from "./format";

/** Small signed difference with an arrow: you against the class, or after against before. */
export function Delta({ from, to, scale, className }: { from: number; to: number; scale: Scale; className?: string }) {
  const d = diffOf(to, from);
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap tabular-nums text-muted-foreground", className)}>
      <svg aria-hidden width="9" height="9" viewBox="0 0 10 10" className={cn("shrink-0", d > 0 ? "fill-grade-top" : d < 0 ? "fill-grade-low" : "fill-muted-foreground")}>
        {d > 0 ? <path d="M5 1.5 9 8H1z" /> : d < 0 ? <path d="M5 8.5 1 2h8z" /> : <rect x="1" y="4" width="8" height="2" rx="1" />}
      </svg>
      {fmtDiff(d, scale)}
    </span>
  );
}

/** One average with the class next to it. */
export function Figure({ label, value, scale, klass, change, note, big, fold }: { label: string; value: number; scale: Scale; klass?: number; /** How it moved lately: the earlier value and over how many days. */ change?: { from: number; to: number; days: number }; note?: string; big?: boolean; /** On phones the note opens from a help button by the label. */ fold?: boolean }) {
  const [open, setOpen] = useState(false);
  const line = "mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground max-md:gap-x-1.5 max-md:text-xs";
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {label}
        {fold && note && (
          <button type="button" aria-expanded={open} aria-label="Kā to rēķina" onClick={() => setOpen((o) => !o)} className="relative shrink-0 rounded-full after:absolute after:-inset-3.5 md:hidden">
            <CircleHelp aria-hidden size={16} />
          </button>
        )}
      </p>
      <p className={cn("font-bold tracking-tight tabular-nums", big ? "mt-1.5 mb-1 text-[length:min(var(--t-2xl),12vw)] md:text-[length:var(--t-2xl)] leading-none max-md:mt-1" : "text-2xl leading-tight")}>{fmtAvg(value, scale)}</p>
      {klass != null && (
        <p className={line}>
          <span className="whitespace-nowrap">klasē {fmtAvg(klass, scale)}</span>
          <Delta from={klass} to={value} scale={scale} />
        </p>
      )}
      {change && (
        <p className={line}>
          <span className="whitespace-nowrap">
            <span className="max-md:hidden">pēdējās </span>
            {change.days} dienās
          </span>
          <Delta from={change.from} to={change.to} scale={scale} />
        </p>
      )}
      {note && <p className={cn("mt-0.5 text-sm text-muted-foreground max-md:text-xs", fold && !open && "max-md:hidden")}>{note}</p>}
    </div>
  );
}
