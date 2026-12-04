import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { subjectStyle } from "../lib/subjects";

interface CardProps {
  title?: ReactNode;
  /** Link shown at the top right, e.g. "Visi" → /grades. */
  action?: { to: string; label: string };
  children: ReactNode;
  /** Remove inner padding (for edge-to-edge lists). */
  flush?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Anchor id, e.g. for /profile#zvani. */
  id?: string;
}

/** A module on a page: dashboard widgets, grouped lists. One level only — don't nest cards. */
export function Card({ title, action, children, flush, className, style, id }: CardProps) {
  return (
    <section id={id} className={cn("rounded-xl bg-card ring-1 ring-border", !flush && "p-4 min-[600px]:p-6", className)} style={style}>
      {(title || action) && (
        <header className={cn("mb-3 flex items-baseline justify-between gap-3", flush && "px-4 pt-4 pb-2 min-[600px]:px-6 min-[600px]:pt-6")}>
          {title && <h2 className="text-base font-semibold">{title}</h2>}
          {action && (
            <Link to={action.to} className="py-1.5 text-sm font-semibold text-primary hover:underline pointer-coarse:py-3">
              {action.label}
            </Link>
          )}
        </header>
      )}
      {children}
    </section>
  );
}

/** Coloured dot for a subject. */
export function SubjectDot({ name, size = 10 }: { name: string; size?: number }) {
  return <span aria-hidden className="inline-block shrink-0 rounded-full bg-(--subj)" style={{ ...subjectStyle(name), width: size, height: size }} />;
}

/** Subject name with its colour dot. */
export function Subject({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <SubjectDot name={name} />
      <span className="truncate">{name}</span>
    </span>
  );
}
