import { num } from "../lib/format";
import s from "./Grade.module.css";

interface Props {
  value: string;
  /** Tests (pārbaudes darbi) are shown as a solid pill; ordinary grades as a tinted pill. */
  test?: boolean;
  size?: "sm" | "md" | "lg";
  /** Accessible description, e.g. "Matemātika, pārbaudes darbs". */
  label?: string;
}

/** Colour band for a grade on the 1–10 scale; percentages map to /10. Non-numeric → "none". */
export function gradeBand(value: string): "top" | "good" | "mid" | "low" | "none" {
  const v = value.trim();
  let n = num(v);
  if (n === null) return "none";
  if (v.endsWith("%")) n = n / 10;
  if (n >= 9) return "top";
  if (n >= 7) return "good";
  if (n >= 5) return "mid";
  return "low";
}

/** CSS colour for a grade value (for charts). */
export const gradeColor = (value: string) => `var(--g-${gradeBand(value)})`;

/** A grade pill, colour-coded by value (green 9–10, blue 7–8, amber 5–6, red 1–4, grey for n/AP/ns). */
export function Grade({ value, test, size = "md", label }: Props) {
  const v = value.trim();
  const pct = v.endsWith("%");
  const shown = pct ? `${Math.round(num(v) ?? 0)}%` : v;
  return (
    <span
      className={[s.grade, s[size], s[gradeBand(v)], test && s.test, (pct || shown.length > 2) && s.wide].filter(Boolean).join(" ")}
      aria-label={label ? `${label}: ${v}${test ? ", pārbaudes darbs" : ""}` : undefined}
      title={label}
    >
      {shown}
    </span>
  );
}
