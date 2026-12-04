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
export function Figure({ label, value, scale, klass, change, note, big }: { label: string; value: number; scale: Scale; klass?: number; /** How it moved lately: the earlier value and over what. */ change?: { from: number; to: number; over: string }; note?: string; big?: boolean }) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("font-bold tracking-tight tabular-nums", big ? "mt-1.5 mb-1 text-[length:var(--t-2xl)] leading-none" : "text-2xl leading-tight")}>{fmtAvg(value, scale)}</p>
      {klass != null && (
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          <span className="whitespace-nowrap">klasē {fmtAvg(klass, scale)}</span>
          <Delta from={klass} to={value} scale={scale} />
        </p>
      )}
      {change && (
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          <span className="whitespace-nowrap">{change.over}</span>
          <Delta from={change.from} to={change.to} scale={scale} />
        </p>
      )}
      {note && <p className="mt-0.5 text-sm text-muted-foreground">{note}</p>}
    </div>
  );
}
