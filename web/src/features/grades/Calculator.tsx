import { useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { plural } from "../../lib/format";
import type { GradeEntry } from "./data";
import { Delta } from "./Delta";
import { fmtAvg } from "./format";
import { averages, bestNeeded, isReached, lowestNeeded, valuesOn } from "./stats";

const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const STEP = 0.5;
const MIN = 1;
const MAX = 10;

/** First step strictly above the average (8,50 → 9,00). */
const firstTarget = (avg: number | null) => (avg == null ? MAX - STEP * 2 : Math.min(MAX, Math.floor(avg / STEP + 1e-9) * STEP + STEP));

/** "Ko man vajag?": try out grades you might still get. Percentages are left out. Nothing leaves this device. */
export function Calculator({ grades }: { grades: GradeEntry[] }) {
  const [extra, setExtra] = useState<number[]>([]);
  const [picked, setPicked] = useState<number | null>(null);

  const mine = valuesOn(grades, "numeric");
  const values = [...mine, ...extra];
  const now = averages(grades).numeric;
  const next = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const target = picked ?? firstTarget(now);
  const step = (d: number) => setPicked(Math.min(MAX, Math.max(MIN, target + d * STEP)));

  return (
    <div className="grid gap-7">
      <div aria-live="polite">
        <p className="text-sm text-muted-foreground">Vidējā atzīme</p>
        <p className="text-2xl leading-tight font-semibold tracking-tight">{next == null ? "–" : fmtAvg(next, "numeric")}</p>
        <p className="min-h-5 text-sm">{now != null && next != null && now !== next ? <Delta from={now} to={next} scale="numeric" /> : null}</p>
      </div>

      <section aria-labelledby="calc-add">
        <h3 id="calc-add" className="mb-2.5 font-semibold">
          Pievieno atzīmes
        </h3>
        <div role="group" aria-label="Pievienot atzīmi" className="grid grid-cols-5 gap-1.5 sm:flex sm:flex-wrap">
          {GRADES.map((g) => (
            <Button key={g} type="button" variant="outline" size="icon" className="tabular-nums pointer-coarse:size-11" onClick={() => setExtra((xs) => [...xs, g])} aria-label={`Pievienot ${g}`}>
              {g}
            </Button>
          ))}
        </div>
        {extra.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <ul aria-label="Pievienotās atzīmes" className="contents">
              {extra.map((g, i) => (
                <li key={i}>
                  <button type="button" onClick={() => setExtra((xs) => xs.filter((_, j) => j !== i))} aria-label={`Noņemt ${g}`} className="inline-flex items-center gap-1 rounded-md border p-1 pr-1.5 hover:bg-accent pointer-coarse:min-h-11">
                    <span className="px-1 text-sm font-semibold tabular-nums">{g}</span>
                    <X aria-hidden size={14} className="text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
            <Button type="button" variant="ghost" size="sm" onClick={() => setExtra([])} className="pointer-coarse:h-11">
              Notīrīt
            </Button>
          </div>
        )}
      </section>

      <section aria-labelledby="calc-goal">
        <h3 id="calc-goal" className="mb-2.5 font-semibold">
          Ko man vajag?
        </h3>
        <div role="group" aria-label="Mērķis" className="flex items-center gap-1">
          <span className="mr-2 text-sm text-muted-foreground">Mērķis</span>
          <Button type="button" variant="outline" size="icon" onClick={() => step(-1)} disabled={target <= MIN} aria-label="Samazināt mērķi" className="pointer-coarse:size-11">
            <Minus aria-hidden />
          </Button>
          <output className="min-w-16 text-center text-lg font-semibold tabular-nums">{fmtAvg(target, "numeric")}</output>
          <Button type="button" variant="outline" size="icon" onClick={() => step(1)} disabled={target >= MAX} aria-label="Palielināt mērķi" className="pointer-coarse:size-11">
            <Plus aria-hidden />
          </Button>
        </div>
        <Answer values={values} target={target} />
      </section>

      <p className="text-sm text-muted-foreground">
        Parastā vidējā no atzīmēm, bez procentu vērtējumiem.
        {grades.some((g) => g.isWeighted) && " Atzīmju svari šeit netiek ņemti vērā."} Nekas netiek nosūtīts.
      </p>
    </div>
  );
}

const COUNTS = [1, 2, 3];

/** What the next one, two or three works must be for the average to show at least the target. */
function Answer({ values, target }: { values: number[]; target: number }) {
  const reached = isReached(values, target);
  const best = bestNeeded(values, target, "numeric");
  const t = fmtAvg(target, "numeric");
  const text = (g: number | null) => (g == null ? "nepietiek pat ar 10" : g === MIN ? "der jebkura atzīme" : `vismaz ${g}`);

  return (
    <div className="mt-4" aria-live="polite">
      <p>
        {reached
          ? `Mērķis ${t} jau ir sasniegts. Lai to noturētu:`
          : best == null
            ? `Vidējo ${t} praktiski vairs nevar sasniegt: nepietiek pat ar ${plural(30, "darbu", "darbiem")} pēc kārtas, kuros ir 10.`
            : best > COUNTS.length
              ? `Līdz ${t} vajag vismaz ${plural(best, "darbu", "darbus")} pēc kārtas, kuros ir 10.`
              : `Lai vidējā būtu vismaz ${t}:`}
      </p>
      {(reached || (best != null && best <= COUNTS.length)) && (
        <dl className="mt-2 grid max-w-md divide-y">
          {COUNTS.map((k) => {
            const g = lowestNeeded(values, target, k, "numeric");
            return (
              <div key={k} className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">{k === 1 ? "nākamajā darbā" : `nākamajos ${k} darbos, katrā`}</dt>
                <dd className={g == null ? "text-right text-muted-foreground" : "text-right font-semibold tabular-nums"}>{text(g)}</dd>
              </div>
            );
          })}
        </dl>
      )}
    </div>
  );
}
