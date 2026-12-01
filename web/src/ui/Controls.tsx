import type { ButtonHTMLAttributes, ReactNode } from "react";
import s from "./Controls.module.css";

/** Segmented control for switching views/filters within a page. */
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string }) {
  return (
    <div className={s.segmented} role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={o.value === value} className={s.seg} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "icon" };
export function Button({ variant = "ghost", className, ...p }: BtnProps) {
  return <button type="button" {...p} className={[s.btn, s[variant], className].filter(Boolean).join(" ")} />;
}

/** Highlighter mark — for tests and "today". Use sparingly. */
export function Mark({ children }: { children: ReactNode }) {
  return <mark className={s.mark}>{children}</mark>;
}

/** Small neutral tag, e.g. lesson type abbreviation or room. */
export function Tag({ children }: { children: ReactNode }) {
  return <span className={s.tag}>{children}</span>;
}

export const Chevron = ({ dir = "right" }: { dir?: "left" | "right" }) => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: dir === "left" ? "scaleX(-1)" : undefined }}>
    <path d="M9 6l6 6-6 6" />
  </svg>
);
