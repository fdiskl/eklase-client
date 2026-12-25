import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { subjectIcon, subjectStyle, useSubjectColors } from "../lib/subjects";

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

/** Coloured dot for a subject, or the emoji the user gave it. */
export function SubjectDot({ name, size = 10 }: { name: string; size?: number }) {
  useSubjectColors();
  const icon = subjectIcon(name);
  if (icon)
    return (
      <span aria-hidden className="inline-grid shrink-0 place-items-center leading-none" style={{ width: size * 1.6, height: size, fontSize: size * 1.4 }}>
        {icon}
      </span>
    );
  return <span aria-hidden className="inline-block shrink-0 rounded-full bg-(--subj)" style={{ ...subjectStyle(name), width: size, height: size }} />;
}

/** The subject's emoji before its name, where the colour is on the whole block and there's no dot. Nothing without one. */
export function SubjectIcon({ name }: { name: string }) {
  useSubjectColors();
  const icon = subjectIcon(name);
  return icon && <span aria-hidden>{icon}&nbsp;</span>;
}

/** Subject name with its colour dot. */
export function Subject({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn("inline-flex max-w-full min-w-0 items-center gap-2", className)}>
      <SubjectDot name={name} />
      <span className="truncate">{name}</span>
    </span>
  );
}
