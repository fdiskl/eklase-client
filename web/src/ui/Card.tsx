import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import { subjectStyle } from "../lib/subjects";
import s from "./Card.module.css";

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
    <section id={id} className={[s.card, flush && s.flush, className].filter(Boolean).join(" ")} style={style}>
      {(title || action) && (
        <header className={s.head}>
          {title && <h2 className={s.title}>{title}</h2>}
          {action && (
            <Link to={action.to} className={s.action}>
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
  return <span aria-hidden className={s.dot} style={{ ...subjectStyle(name), width: size, height: size }} />;
}

/** Subject name with its colour dot. */
export function Subject({ name, className }: { name: string; className?: string }) {
  return (
    <span className={[s.subject, className].filter(Boolean).join(" ")}>
      <SubjectDot name={name} />
      <span>{name}</span>
    </span>
  );
}
