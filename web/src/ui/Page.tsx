import type { ReactNode } from "react";
import s from "./Page.module.css";

/** Standard page frame: title row + content. Keep titles short and plain ("Atzīmes", "Pasts"). */
export function Page({ title, subtitle, actions, children }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className={s.page}>
      <header className={s.header}>
        <div className={s.titles}>
          <h1>{title}</h1>
          {subtitle && <p className={s.subtitle}>{subtitle}</p>}
        </div>
        {actions && <div className={s.actions}>{actions}</div>}
      </header>
      {children}
    </div>
  );
}

/** A titled block within a page. The heading sits on a ruled line. */
export function Section({ title, aside, children }: { title: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={s.section}>
      <div className={s.sectionHead}>
        <h2>{title}</h2>
        {aside && <div className={s.aside}>{aside}</div>}
      </div>
      {children}
    </section>
  );
}
