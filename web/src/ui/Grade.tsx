import { Scale } from "lucide-react";
import { num } from "../lib/format";
import { fmtWeight, useWeight } from "../lib/weights";
import s from "./Grade.module.css";

interface Props {
  value: string;
  /** Tests (pārbaudes darbi) are shown as a solid pill; ordinary grades as a tinted pill. */
  test?: boolean;
  size?: "sm" | "md" | "lg";
  /** Accessible description, e.g. "Matemātika, pārbaudes darbs". */
  label?: string;
  /** Evaluation id and `isWeighted`: a weighted grade shows its weight (fetched once, see lib/weights). */
  id?: number;
  weighted?: boolean;
  /** The weight in percent, when the caller already has it. */
  weight?: number | null;
  /** Mark a weighted grade with a small weights badge on the pill's corner, no percentage (and no fetch): for dense rows of grades. */
  compact?: boolean;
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
export function Grade({ value, test, size = "md", label, id, weighted, weight, compact }: Props) {
  const fetched = useWeight(weight === undefined && !compact ? id : null, weighted);
  if (compact && weighted) {
    return (
      <span className={s.cornered}>
        <Pill value={value} test={test} size={size} label={label} weighted />
        <span className={s.corner} title="Svērts vērtējums">
          <Scale className={s.cornerIcon} strokeWidth={2.5} aria-hidden />
        </span>
      </span>
    );
  }
  const w = weight ?? fetched;
  const pill = <Pill value={value} test={test} size={size} label={label} weight={w} />;
  if (w == null) return pill;
  return (
    <span className={s.weighted}>
      {pill}
      <Badge w={w} />
    </span>
  );
}

/** A weighted grade's share of the final grade, on its own: for rows that keep the pill bare and put it by the date. */
export function WeightBadge({ id, weighted, weight }: { id?: number; weighted?: boolean; weight?: number | null }) {
  const fetched = useWeight(weight === undefined ? id : null, weighted);
  const w = weight ?? fetched;
  return w == null ? null : <Badge w={w} />;
}

function Badge({ w }: { w: number }) {
  const text = `svars ${fmtWeight(w)} no gala vērtējuma`;
  return (
    <span className={s.weight} title={text}>
      <Scale className={s.weightIcon} strokeWidth={2.25} aria-hidden />
      <span aria-hidden>{fmtWeight(w)}</span>
      <span className="visually-hidden">{text}</span>
    </span>
  );
}

function Pill({ value, test, size = "md", label, weight, weighted }: Omit<Props, "id" | "compact">) {
  const v = value.trim();
  const pct = v.endsWith("%");
  const shown = pct ? `${Math.round(num(v) ?? 0)}%` : v;
  const extra = weight != null ? `, svars ${fmtWeight(weight)}` : weighted ? ", svērts" : "";
  return (
    <span
      className={[s.grade, s[size], s[gradeBand(v)], test && s.test, (pct || shown.length > 2) && s.wide].filter(Boolean).join(" ")}
      aria-label={label || extra ? `${label ? `${label}: ` : ""}${v}${test ? ", pārbaudes darbs" : ""}${extra}` : undefined}
      title={extra ? undefined : label}
    >
      {shown}
    </span>
  );
}

