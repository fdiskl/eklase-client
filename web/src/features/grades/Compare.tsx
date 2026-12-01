import { fmtNum } from "../../lib/format";
import type { Scale } from "./data";
import { fmtAvg } from "./format";
import s from "./Compare.module.css";

/** Difference rounded the way it's shown (two decimals, or one for percent), so "0,00" counts as equal. */
export function diffOf(student: number, klass: number, scale: Scale) {
  const f = scale === "percent" ? 10 : 100;
  return Math.round(student * f) / f - Math.round(klass * f) / f;
}

export function Arrow({ d }: { d: number }) {
  const dir = d > 1e-9 ? "up" : d < -1e-9 ? "down" : "same";
  return (
    <svg aria-hidden width="10" height="10" viewBox="0 0 10 10" className={[s.arrow, s[dir]].join(" ")}>
      {dir === "up" ? <path d="M5 1.5 9 8H1z" /> : dir === "down" ? <path d="M5 8.5 1 2h8z" /> : <rect x="1" y="4" width="8" height="2" rx="1" />}
    </svg>
  );
}

/** Compact "▲ klase 8,44": the arrow says whether you're above or below; the text says it too, for screen readers. */
export function Compare({ student, klass, scale }: { student: number; klass: number; scale: Scale }) {
  const d = diffOf(student, klass, scale);
  const rel = d > 0 ? "tava vidējā ir augstāka" : d < 0 ? "tava vidējā ir zemāka" : "tava vidējā ir tāda pati";
  return (
    <span className={s.compare} title={`Klases vidējā ${fmtAvg(klass, scale)}`}>
      <Arrow d={d} />
      <span aria-hidden>klase {fmtAvg(klass, scale)}</span>
      <span className="visually-hidden">
        Klases vidējā {fmtAvg(klass, scale)}, {rel}.
      </span>
    </span>
  );
}

/** "+0,12 virs klases vidējās" / "−0,05 zem klases vidējās" / "tieši kā klases vidējā". */
export function deltaText(student: number, klass: number, scale: Scale) {
  const d = diffOf(student, klass, scale);
  const digits = scale === "percent" ? 1 : 2;
  const unit = scale === "percent" ? " procentpunkti" : "";
  if (d === 0) return "tieši kā klases vidējā";
  return `${d > 0 ? "+" : "−"}${fmtNum(Math.abs(d), digits)}${unit} ${d > 0 ? "virs" : "zem"} klases vidējās`;
}
