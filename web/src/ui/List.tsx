import type { ReactNode } from "react";
import { subjectStyle } from "../lib/subjects";
import s from "./List.module.css";

/** A ruled list — the default way to show rows of things. Not cards. */
export function Ruled({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={[s.ruled, className].filter(Boolean).join(" ")}>{children}</ul>;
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
      {lead !== undefined && <span className={s.lead}>{lead}</span>}
      <span className={s.body}>{children}</span>
      {trail !== undefined && <span className={s.trail}>{trail}</span>}
    </>
  );
  return (
    <li className={[s.row, marked && s.marked, subject && s.subj].filter(Boolean).join(" ")} style={subject ? subjectStyle(subject) : undefined}>
      {onClick ? (
        <button type="button" className={s.inner} onClick={onClick}>
          {body}
        </button>
      ) : (
        <div className={s.inner}>{body}</div>
      )}
    </li>
  );
}
