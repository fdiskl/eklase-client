import { num } from "../lib/format";
import s from "./Grade.module.css";

interface Props {
  value: string;
  /** Tests (pārbaudes darbi) are circled, like on paper. */
  test?: boolean;
  size?: "sm" | "md" | "lg";
  /** Accessible description, e.g. "Matemātika, pārbaudes darbs". */
  label?: string;
}

/** A grade written in teacher's red pen. Handles "8", "AP", "ns", "i", "85%", etc. */
export function Grade({ value, test, size = "md", label }: Props) {
  const n = num(value);
  const isNumeric = n !== null && /^\d+$/.test(value.trim());
  const long = value.trim().length > 2;
  // A stable, slight tilt per value so a column of grades looks hand-written but not random on re-render.
  const tilt = ((value.charCodeAt(0) * 7 + value.length * 3) % 7) - 3;
  return (
    <span
      className={[s.grade, s[size], test && s.test, !isNumeric && s.word, long && s.long].filter(Boolean).join(" ")}
      style={{ "--tilt": `${tilt}deg` } as React.CSSProperties}
      aria-label={label ? `${label}: ${value}` : undefined}
      title={label}
    >
      {value.trim()}
    </span>
  );
}
