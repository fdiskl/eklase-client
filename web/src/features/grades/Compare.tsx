import type { Scale } from "./data";
import { fmtAvg, scaleMax } from "./format";
import s from "./Compare.module.css";

/**
 * Restrained "you vs class" bar: the ink bar is your average, the tick is the class average.
 * The numbers are also written out, so colour and position are never the only cue.
 */
export function Compare({ student, klass, scale, wide, hideText }: { student: number; klass: number; scale: Scale; wide?: boolean; hideText?: boolean }) {
  const max = scaleMax(scale);
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  const label = `Tava vidējā ${fmtAvg(student, scale)}, klases vidējā ${fmtAvg(klass, scale)}`;
  return (
    <span className={[s.compare, wide && s.wide].filter(Boolean).join(" ")} role="img" aria-label={label} title={label}>
      <span className={s.track} aria-hidden>
        <span className={s.bar} style={{ width: pct(student) }} />
        <span className={s.tick} style={{ left: pct(klass) }} />
      </span>
      {!hideText && (
        <span className={s.text} aria-hidden>
          klasē {fmtAvg(klass, scale)}
        </span>
      )}
    </span>
  );
}
