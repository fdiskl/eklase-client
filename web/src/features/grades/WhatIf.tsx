import { useState } from "react";
import { fmtNum, plural } from "../../lib/format";
import { Card } from "../../ui/Card";
import { Grade, gradeColor } from "../../ui/Grade";
import { Arrow } from "./Compare";
import { mean, tensNeeded } from "./stats";
import s from "./WhatIf.module.css";

const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** First half-step strictly above the average (8,50 → 9,00; 9,33 → 9,50), at most 10. */
const nextTarget = (avg: number | null) => Math.min(10, avg == null ? 9 : Math.floor(avg * 2 + 1e-9) / 2 + 0.5);

/**
 * "Ko man vajag?" — try out grades you might still get. Everything stays on this device; nothing is sent anywhere.
 * Uses the same plain mean as the rest of the page (n, AP and percentages never count).
 */
export function WhatIf({ values }: { values: number[] }) {
  const now = mean(values);
  const [extra, setExtra] = useState<number[]>([]);
  const [target, setTarget] = useState(() => nextTarget(now));
  const all = [...values, ...extra];
  const next = mean(all);
  const delta = now != null && next != null ? Math.round(next * 100) / 100 - Math.round(now * 100) / 100 : 0;
  const k = tensNeeded(all, target);
  const t = fmtNum(target, 2);

  let answer: string;
  if (k === 0) answer = `Vidējā jau ir vismaz ${t}.`;
  else if (k == null) answer = `Vidējo ${t} vairs nevar sasniegt: pat ar desmitniekiem vien tā paliks zemāka.`;
  else if (k <= 6) answer = `Lai sasniegtu ${t}, vajag vēl: ${Array(k).fill("10").join(", ")}.`;
  else answer = `Lai sasniegtu ${t}, vajag vēl ${plural(k, "desmitnieku", "desmitniekus")} pēc kārtas${k > 30 ? " — praktiski nesasniedzami" : ""}.`;

  const step = (d: number) => setTarget((v) => Math.min(10, Math.max(1, Math.round((v + d) * 2) / 2)));
  const nextShown = next != null ? fmtNum(next, 2) : null;

  return (
    <Card title="Ko man vajag?">
      <p className={s.intro}>Pievieno atzīmes, ko vēl varētu dabūt, un redzi, kā mainītos vidējā. Tas paliek tikai šajā ierīcē.</p>

      <div className={s.result} aria-live="polite">
        <div>
          <p className={s.label}>{extra.length ? "Ar pievienotajām" : "Tagad"}</p>
          <p className={s.value} style={nextShown ? { color: gradeColor(nextShown) } : undefined}>
            {nextShown ?? "–"}
          </p>
        </div>
        {extra.length > 0 && now != null && (
          <p className={s.change}>
            <Arrow d={delta} />
            {delta === 0 ? "bez izmaiņām" : `${delta > 0 ? "+" : "−"}${fmtNum(Math.abs(delta), 2)}`}
            <span className={s.was}>tagad {fmtNum(now, 2)}</span>
          </p>
        )}
      </div>

      <div className={s.pad} role="group" aria-label="Pievienot atzīmi">
        {GRADES.map((g) => (
          <button key={g} type="button" className={s.key} style={{ color: gradeColor(String(g)) }} onClick={() => setExtra((xs) => [...xs, g])} aria-label={`Pievienot ${g}`}>
            {g}
          </button>
        ))}
      </div>

      {extra.length > 0 && (
        <div className={s.added}>
          <ul className={s.addedList} aria-label="Pievienotās atzīmes">
            {extra.map((g, i) => (
              <li key={i}>
                <button type="button" className={s.chip} onClick={() => setExtra((xs) => xs.filter((_, j) => j !== i))} aria-label={`Noņemt ${g}`} title="Noņemt">
                  <Grade value={String(g)} size="sm" />
                  <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className={s.reset} onClick={() => setExtra([])}>
            Notīrīt
          </button>
        </div>
      )}

      <div className={s.goal}>
        <div className={s.goalRow}>
          <span className={s.label} id="whatif-target">
            Mērķis
          </span>
          <div className={s.stepper} role="group" aria-labelledby="whatif-target">
            <button type="button" onClick={() => step(-0.5)} disabled={target <= 1} aria-label="Samazināt mērķi par 0,5">
              −
            </button>
            <output className={s.target}>
              {t}
            </output>
            <button type="button" onClick={() => step(0.5)} disabled={target >= 10} aria-label="Palielināt mērķi par 0,5">
              +
            </button>
          </div>
        </div>
        <p className={s.answer} aria-live="polite">
          {answer}
        </p>
      </div>
    </Card>
  );
}
