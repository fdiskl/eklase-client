import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { subjectStyle } from "../lib/subjects";

/** A ruled list — the default way to show rows of things. Not cards. */
export function Ruled({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn("m-0 list-none p-0", className)}>{children}</ul>;
}

interface RowProps {
  /** Left slot, usually a time, lesson number or a <Grade>. */
  lead?: ReactNode;
  children: ReactNode;
  /** Right slot: meta, date, chevron. */
  trail?: ReactNode;
  onClick?: () => void;
  /** Highlight the row (e.g. today, unread). */
  marked?: boolean;
  /** Subject name: draws the subject's colour stripe on the left. */
  subject?: string;
}

export function Row({ lead, children, trail, onClick, marked, subject }: RowProps) {
  const body = (
    <>
      {lead !== undefined && <span className="grid min-w-9 shrink-0 place-items-center text-muted-foreground">{lead}</span>}
      <span className="min-w-0 flex-1">{children}</span>
      {trail !== undefined && <span className="shrink-0 text-right text-sm text-muted-foreground">{trail}</span>}
    </>
  );
  const inner = cn("flex min-h-14 w-full items-center gap-3 px-2 py-3 text-left", subject && "pl-[18px]", marked && "rounded-md bg-urgent/20");
  return (
    <li
      className={cn(
        "relative border-b last:border-b-0",
        subject && "before:absolute before:inset-y-3 before:left-0.5 before:w-1 before:rounded-sm before:bg-(--subj) before:content-['']",
      )}
      style={subject ? subjectStyle(subject) : undefined}
    >
      {onClick ? (
        <button type="button" className={cn(inner, "rounded-md", marked ? "hover:bg-urgent/35" : "hover:bg-accent")} onClick={onClick}>
          {body}
        </button>
      ) : (
        <div className={inner}>{body}</div>
      )}
    </li>
  );
}
