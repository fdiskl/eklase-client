import { useState, type FormEvent } from "react";
import { Minus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmtNum, num, plural } from "../../lib/format";
import { Segmented } from "../../ui/Controls";
import type { GradeEntry, Scale } from "./data";
import { Delta } from "./Delta";
import { EstimateHelp } from "./Estimate";
import { fmtAvg } from "./format";
import { averages, bestNeeded, bounds, converted, estimate, gradeToPercent, isReached, lowestNeeded, valuesOn, type Scored, type Value } from "./stats";

type Goal = Scored | "estimate";
const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const STEP: Record<Scored, number> = { numeric: 0.5, percent: 5 };
const scaleOfGoal = (g: Goal): Scored => (g === "percent" ? "percent" : "numeric");
const show = (v: { scale: Scale; n: number | null }) => (v.scale === "percent" ? `${fmtNum(v.n!, v.n! % 1 ? 1 : 0)}%` : String(v.n));

/** First step strictly above the average (8,50 → 9,00; 56% → 60%). */
function firstTarget(avg: number | null, scale: Scored) {
  const step = STEP[scale];
  const { max } = bounds(scale);
  return avg == null ? max - step * 2 : Math.min(max, Math.floor(avg / step + 1e-9) * step + step);
}

/** "Ko man vajag?": try out grades and percentages you might still get. Nothing leaves this device. */
export function Calculator({ grades }: { grades: GradeEntry[] }) {
  const [extra, setExtra] = useState<Value[]>([]);
  const [goal, setGoal] = useState<Goal>(() => (averages(grades).numeric == null && averages(grades).percent != null ? "percent" : "numeric"));
  const [targets, setTargets] = useState<Partial<Record<Goal, number>>>({});
  const [pct, setPct] = useState("");
  const [pctError, setPctError] = useState(false);

  const all: Value[] = [...grades, ...extra];
  const now = averages(grades);
  const next = averages(all);
  const nowEst = estimate(grades);
  const nextEst = estimate(all);
  const hasEstimate = nextEst != null;
  const shownGoal: Goal = goal === "estimate" && !hasEstimate ? "numeric" : goal;

  const scale = scaleOfGoal(shownGoal);
  const values = shownGoal === "estimate" ? converted(all) : valuesOn(all, scale);
  const nowOfGoal = shownGoal === "estimate" ? nowEst : now[scale];
  const target = targets[shownGoal] ?? firstTarget(nowOfGoal, scale);
  const { min, max } = bounds(scale);
  const step = (d: number) => setTargets((t) => ({ ...t, [shownGoal]: Math.min(max, Math.max(min, target + d * STEP[scale])) }));

  const addPercent = (e: FormEvent) => {
    e.preventDefault();
    const ok = /^\s*\d{1,3}([.,]\d+)?\s*%?\s*$/.test(pct);
    const n = ok ? num(pct) : null;
    if (n == null || n < 0 || n > 100) return setPctError(true);
    setPctError(false);
    setPct("");
    setExtra((xs) => [...xs, { scale: "percent", n }]);
  };

  return (
    <div className="grid gap-7">
      <div className="flex flex-wrap gap-x-10 gap-y-4" aria-live="polite">
        <Result label="Atzīmes" from={now.numeric} to={next.numeric} scale="numeric" />
        <Result label="Procenti" from={now.percent} to={next.percent} scale="percent" />
        {hasEstimate && (
          <div className="flex items-start gap-1">
            <Result label="Kopā (mūsu aplēse)" from={nowEst} to={nextEst} scale="numeric" />
            <EstimateHelp />
          </div>
        )}
      </div>

      <section aria-labelledby="calc-add">
        <h3 id="calc-add" className="mb-2.5 font-semibold">
          Pievieno vērtējumus
        </h3>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div role="group" aria-label="Pievienot atzīmi" className="grid grid-cols-5 gap-1.5 sm:flex sm:flex-wrap">
            {GRADES.map((g) => (
              <Button key={g} type="button" variant="outline" size="icon" className="tabular-nums pointer-coarse:size-11" onClick={() => setExtra((xs) => [...xs, { scale: "numeric", n: g }])} aria-label={`Pievienot ${g}`}>
                {g}
              </Button>
            ))}
          </div>
          <form onSubmit={addPercent} noValidate className="flex items-center gap-2">
            <Input
              value={pct}
              onChange={(e) => {
                setPct(e.target.value);
                setPctError(false);
              }}
              inputMode="decimal"
              placeholder="75%"
              aria-label="Procenti, 0–100"
              aria-invalid={pctError}
              aria-describedby={pctError ? "pct-err" : undefined}
              className="w-20 pointer-coarse:h-11"
            />
            <Button type="submit" variant="outline" className="pointer-coarse:h-11">
              Pievienot %
            </Button>
          </form>
        </div>
        {pctError && (
          <p id="pct-err" role="alert" className="mt-2 text-sm text-destructive">
            Ieraksti skaitli no 0 līdz 100, piemēram, 57,5.
          </p>
        )}
        {extra.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <ul aria-label="Pievienotie vērtējumi" className="contents">
              {extra.map((v, i) => (
                <li key={i}>
                  <button type="button" onClick={() => setExtra((xs) => xs.filter((_, j) => j !== i))} aria-label={`Noņemt ${show(v)}`} className="inline-flex items-center gap-1 rounded-md border p-1 pr-1.5 hover:bg-accent pointer-coarse:min-h-11">
                    <span className="px-1 text-sm font-semibold tabular-nums">{show(v)}</span>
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
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Segmented
            label="Kurai vidējai ir mērķis"
            value={shownGoal}
            onChange={setGoal}
            options={[
              { value: "numeric", label: "Atzīmes" },
              { value: "percent", label: "Procenti" },
              ...(hasEstimate ? [{ value: "estimate" as const, label: "Aplēse" }] : []),
            ]}
          />
          <div role="group" aria-label="Mērķis" className="flex items-center gap-1">
            <span className="mr-2 text-sm text-muted-foreground">Mērķis</span>
            <Button type="button" variant="outline" size="icon" onClick={() => step(-1)} disabled={target <= min} aria-label="Samazināt mērķi" className="pointer-coarse:size-11">
              <Minus aria-hidden />
            </Button>
            <output className="min-w-16 text-center text-lg font-semibold tabular-nums">{fmtAvg(target, scale)}</output>
            <Button type="button" variant="outline" size="icon" onClick={() => step(1)} disabled={target >= max} aria-label="Palielināt mērķi" className="pointer-coarse:size-11">
              <Plus aria-hidden />
            </Button>
          </div>
        </div>
        <Answer values={values} target={target} goal={shownGoal} />
      </section>

      <p className="text-sm text-muted-foreground">
        Parastā vidējā, katra skala atsevišķi.
        {grades.some((g) => g.isWeighted) && " Atzīmju svari šeit netiek ņemti vērā."} Nekas netiek nosūtīts.
      </p>
    </div>
  );
}

function Result({ label, from, to, scale }: { label: string; from: number | null; to: number | null; scale: Scored }) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-2xl leading-tight font-semibold tracking-tight">{to == null ? "–" : fmtAvg(to, scale)}</p>
      <p className="min-h-5 text-sm">{from != null && to != null && from !== to ? <Delta from={from} to={to} scale={scale} /> : null}</p>
    </div>
  );
}

const COUNTS = [1, 2, 3];

/** What the next one, two or three works must be for the average to show at least the target. */
function Answer({ values, target, goal }: { values: number[]; target: number; goal: Goal }) {
  const scale = scaleOfGoal(goal);
  const { min, max } = bounds(scale);
  const reached = isReached(values, target);
  const best = bestNeeded(values, target, scale);
  const t = fmtAvg(target, scale);
  const bestName = goal === "percent" ? "100%" : goal === "estimate" ? "10 vai 95%" : "10";

  const text = (g: number | null) => {
    if (g == null) return `nepietiek pat ar ${bestName}`;
    if (g === min) return "der jebkurš vērtējums";
    if (goal === "percent") return `vismaz ${g}%`;
    return goal === "estimate" ? `vismaz ${g} vai ${gradeToPercent(g)}%` : `vismaz ${g}`;
  };

  return (
    <div className="mt-4" aria-live="polite">
      <p>
        {reached
          ? `Mērķis ${t} jau ir sasniegts. Lai to noturētu:`
          : best == null
            ? `Vidējo ${t} praktiski vairs nevar sasniegt: nepietiek pat ar ${plural(30, "darbu", "darbiem")} pēc kārtas, kuros ir ${bestName}.`
            : best > COUNTS.length
              ? `Līdz ${t} vajag vismaz ${plural(best, "darbu", "darbus")} pēc kārtas, kuros ir ${bestName}.`
              : `Lai vidējā būtu vismaz ${t}:`}
      </p>
      {(reached || (best != null && best <= COUNTS.length)) && (
        <dl className="mt-2 grid max-w-md divide-y">
          {COUNTS.map((k) => {
            const g = lowestNeeded(values, target, k, scale);
            return (
              <div key={k} className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">{k === 1 ? "nākamajā darbā" : `nākamajos ${k} darbos, katrā`}</dt>
                <dd className={g == null ? "text-right text-muted-foreground" : "text-right font-semibold tabular-nums"}>{text(g)}</dd>
              </div>
            );
          })}
        </dl>
      )}
      {goal === "percent" && max === 100 && (reached || best != null) && <p className="mt-1 text-xs text-muted-foreground">Procenti noapaļoti uz augšu līdz veselam skaitlim.</p>}
    </div>
  );
}
