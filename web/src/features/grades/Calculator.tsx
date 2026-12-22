import { useState } from "react";
import { Minus, Plus, Target, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { plural } from "../../lib/format";
import { fmtWeight } from "../../lib/weights";
import { Segmented } from "../../ui/Controls";
import { Rolling } from "../../ui/Rolling";
import { Loading } from "../../ui/States";
import type { GradeEntry } from "./data";
import { Delta } from "./Delta";
import { fmtAvg } from "./format";
import { setGoal, useGoals } from "./goals";
import { bestNeeded, isReached, likelyWeight, lowestNeeded, plainItems, valuesOn, weightedItems, weightedMean, type Item } from "./stats";

const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const STEP = 0.5;
const MIN = 1;
const MAX = 10;

type Mode = "weighted" | "plain";

/** First step strictly above the average (8,50 → 9,00). */
const firstTarget = (avg: number | null) => (avg == null ? MAX - STEP * 2 : Math.min(MAX, Math.floor(avg / STEP + 1e-9) * STEP + STEP));

/**
 * "Ko man vajag?": try out grades you might still get. In a subject with weighted grades it works on the weighted
 * average (each grade counts by its weight, as E-klase's "Svērtā"), with a switch to the plain one. Percentages are
 * left out. Nothing leaves this device.
 */
export function Calculator({ subject, grades, weights, weightsPending }: { /** Discipline id, for the saved goal. */ subject: number; grades: GradeEntry[]; weights: Map<number, number>; weightsPending: boolean }) {
  const hasWeighted = grades.some((g) => g.isWeighted && g.scale === "numeric" && g.n != null);
  const [picked, setMode] = useState<Mode>("weighted");
  const mode: Mode = hasWeighted ? picked : "plain";
  const known = mode === "weighted" ? weightedItems(grades, weights) : plainItems(valuesOn(grades, "numeric"));

  return (
    <div className="grid gap-7">
      {hasWeighted && (
        <div>
          <Segmented<Mode>
            label="Kādu vidējo rēķināt"
            value={mode}
            onChange={setMode}
            options={[
              { value: "weighted", label: "Svērtā vidējā" },
              { value: "plain", label: "Parastā vidējā" },
            ]}
          />
        </div>
      )}
      {known ? (
        <Body key={mode} mode={mode} known={known} subject={mode === "plain" && hasWeighted ? null : subject} />
      ) : weightsPending ? (
        <Loading lines={5} />
      ) : (
        <p className="text-muted-foreground">Neizdevās ielādēt atzīmju svarus, tāpēc svērto vidējo nevar aprēķināt. Pamēģini vēlāk vai izvēlies parasto vidējo.</p>
      )}
      <p className="text-sm text-muted-foreground">
        {mode === "weighted"
          ? "Svērtā vidējā, kā to rēķina E-klase: katra atzīme skaitās ar savu svaru (svars × atzīme, dalīts ar svaru summu). Atzīmes bez svara un procentu vērtējumi tajā neskaitās."
          : `Parastā vidējā no atzīmēm, bez procentu vērtējumiem.${hasWeighted ? " Atzīmju svari šeit netiek ņemti vērā." : ""}`}{" "}
        Skolai nekas netiek nosūtīts.
      </p>
    </div>
  );
}

function Body({ mode, known, subject }: { mode: Mode; known: Item[]; /** Null where the average isn't the subject's main one, so no goal can be saved for it. */ subject: number | null }) {
  const weighted = mode === "weighted";
  const [extra, setExtra] = useState<Item[]>([]);
  const [target, setTarget] = useState<number | null>(null);
  const [weight, setWeight] = useState<number>(() => (weighted ? (likelyWeight(known) ?? 10) : 1));

  const items = [...known, ...extra];
  const now = weightedMean(known);
  const next = weightedMean(items);
  const goals = useGoals();
  const saved = subject == null ? undefined : goals[subject];
  const goal = target ?? saved ?? firstTarget(now);
  const step = (d: number) => setTarget(Math.min(MAX, Math.max(MIN, goal + d * STEP)));
  const total = items.reduce((a, x) => a + x.w, 0);
  const usedWeights = [...new Set(known.map((x) => x.w))].sort((a, b) => a - b);

  return (
    <>
      <div aria-live="polite">
        <p className="text-sm text-muted-foreground">{weighted ? "Svērtā vidējā" : "Vidējā atzīme"}</p>
        <p className="text-2xl leading-tight font-semibold tracking-tight">{next == null ? "–" : <Rolling text={fmtAvg(next, "numeric")} />}</p>
        <p className="min-h-5 text-sm">{now != null && next != null && now !== next ? <Delta from={now} to={next} scale="numeric" /> : null}</p>
        {weighted && (
          <p className="text-sm text-muted-foreground">
            Ieskaitīto darbu svars kopā {fmtWeight(total)}
            {total > 100 + 1e-6 && ", vairāk nekā viss gala vērtējums: pārbaudi pievienotos svarus"}
          </p>
        )}
      </div>

      {weighted && (
        <section aria-labelledby="calc-weight">
          <h3 id="calc-weight" className="mb-1 font-semibold">
            Nākamā darba svars
          </h3>
          <p className="mb-2.5 text-sm text-muted-foreground">Ar šo svaru tiek pievienotas atzīmes un rēķināts, ko vajag.</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {usedWeights.map((w) => (
              <Button key={w} type="button" variant={w === weight ? "default" : "outline"} size="sm" aria-pressed={w === weight} onClick={() => setWeight(w)} className="tabular-nums pointer-coarse:h-11">
                {fmtWeight(w)}
              </Button>
            ))}
            <label className="ml-1 flex items-center gap-1.5 text-sm text-muted-foreground">
              cits
              <Input
                type="number"
                inputMode="decimal"
                min={1}
                max={100}
                step={1}
                value={weight}
                onChange={(e) => {
                  const v = Number(e.target.value.replace(",", "."));
                  if (Number.isFinite(v) && v > 0 && v <= 100) setWeight(v);
                }}
                aria-label="Svars procentos"
                className="h-8 w-20 tabular-nums pointer-coarse:h-11"
              />
              %
            </label>
          </div>
        </section>
      )}

      <section aria-labelledby="calc-add">
        <h3 id="calc-add" className="mb-2.5 font-semibold">
          Pievieno atzīmes
        </h3>
        <div role="group" aria-label="Pievienot atzīmi" className="grid w-fit grid-cols-5 gap-2 sm:flex sm:flex-wrap sm:gap-1.5">
          {GRADES.map((g) => (
            <Button key={g} type="button" variant="outline" size="icon" className="tabular-nums pointer-coarse:size-11" onClick={() => setExtra((xs) => [...xs, { n: g, w: weight }])} aria-label={weighted ? `Pievienot ${g} ar svaru ${fmtWeight(weight)}` : `Pievienot ${g}`}>
              {g}
            </Button>
          ))}
        </div>
        {extra.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <ul aria-label="Pievienotās atzīmes" className="contents">
              {extra.map((x, i) => (
                <li key={i}>
                  <button type="button" onClick={() => setExtra((xs) => xs.filter((_, j) => j !== i))} aria-label={`Noņemt ${x.n}${weighted ? ` (${fmtWeight(x.w)})` : ""}`} className="inline-flex items-center gap-1 rounded-md border p-1 pr-1.5 hover:bg-accent pointer-coarse:min-h-11">
                    <span className="px-1 text-sm font-semibold tabular-nums">{x.n}</span>
                    {weighted && <span className="text-xs text-muted-foreground tabular-nums">{fmtWeight(x.w)}</span>}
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
          <Button type="button" variant="outline" size="icon" onClick={() => step(-1)} disabled={goal <= MIN} aria-label="Samazināt mērķi" className="pointer-coarse:size-11">
            <Minus aria-hidden />
          </Button>
          <output className="min-w-16 text-center text-lg font-semibold tabular-nums">
            <Rolling text={fmtAvg(goal, "numeric")} />
          </output>
          <Button type="button" variant="outline" size="icon" onClick={() => step(1)} disabled={goal >= MAX} aria-label="Palielināt mērķi" className="pointer-coarse:size-11">
            <Plus aria-hidden />
          </Button>
          {subject != null &&
            (saved === goal ? (
              <Button type="button" variant="ghost" className="ml-2 pointer-coarse:h-11" onClick={() => (setTarget(goal), setGoal(subject, null))}>
                Noņemt mērķi
              </Button>
            ) : (
              <Button type="button" variant="outline" className="ml-2 pointer-coarse:h-11" onClick={() => setGoal(subject, goal)}>
                <Target aria-hidden />
                Saglabāt
              </Button>
            ))}
        </div>
        {saved != null && <p className="mt-2 text-sm text-muted-foreground">Saglabātais mērķis {fmtAvg(saved, "numeric")} redzams arī Atzīmju sarakstā.</p>}
        <Answer items={items} target={goal} w={weighted ? weight : 1} weighted={weighted} />
      </section>
    </>
  );
}

const COUNTS = [1, 2, 3];

/** What the next one, two or three works (each of weight `w`) must be for the average to show at least the target. */
function Answer({ items, target, w, weighted }: { items: Item[]; target: number; w: number; weighted: boolean }) {
  const reached = isReached(items, target);
  const best = bestNeeded(items, target, "numeric", w);
  const t = fmtAvg(target, "numeric");
  const text = (g: number | null) => (g == null ? "nepietiek pat ar 10" : g === MIN ? "der jebkura atzīme" : `vismaz ${g}`);
  const works = (k: number) => `${plural(k, "darbu", "darbus")}${weighted ? ` ar svaru ${fmtWeight(w)}` : ""}`;

  return (
    <div className="mt-4" aria-live="polite">
      <p>
        {reached
          ? `Mērķis ${t} jau ir sasniegts. Lai to noturētu:`
          : best == null
            ? `Vidējo ${t} praktiski vairs nevar sasniegt: nepietiek pat ar ${plural(30, "darbu", "darbiem")} pēc kārtas, kuros ir 10.`
            : best > COUNTS.length
              ? `Līdz ${t} vajag vismaz ${works(best)} pēc kārtas, kuros ir 10.`
              : `Lai vidējā būtu vismaz ${t}${weighted ? ` (nākamajiem darbiem svars ${fmtWeight(w)})` : ""}:`}
      </p>
      {(reached || (best != null && best <= COUNTS.length)) && (
        <dl className="mt-2 grid max-w-md divide-y">
          {COUNTS.map((k) => {
            const g = lowestNeeded(items, target, k, "numeric", w);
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
