import { said } from "../../lib/children";
import { SubjectDot } from "../../ui/Card";
import { Segmented } from "../../ui/Controls";
import { Empty, Loading } from "../../ui/States";
import { compareOn, ratingTotals, ratingsByDiscipline, subjectSlug, type Comparison } from "./data";
import { Delta } from "./Delta";
import { diffOf, fmtAvg } from "./format";
import type { RowData } from "./Overview";
import { RankBars } from "./RankBars";
import { bounds, type Scored } from "./stats";
import type { RatingsEntry } from "./types";

export function ScaleSwitch({ value, onChange }: { value: Scored; onChange: (s: Scored) => void }) {
  return (
    <Segmented
      label="Atzīmes vai procenti"
      value={value}
      onChange={onChange}
      options={[
        { value: "numeric", label: "Atzīmes" },
        { value: "percent", label: "Procenti" },
      ]}
    />
  );
}

/** Your place in the class on one scale: overall, then subject by subject. */
export function ClassView({ rows, ratings, pending, scale, setScale, onOpen }: { rows: RowData[]; ratings: RatingsEntry[] | null | undefined; pending: boolean; scale: Scored; setScale?: (s: Scored) => void; onOpen: (slug: string) => void }) {
  if (pending || rows.some((r) => r.pending)) return <Loading lines={8} />;
  const total = ratingTotals(ratings, scale);
  const cmp = ratingsByDiscipline(ratings);
  const list = rows
    .map((r) => ({ r, c: compareOn(scale, cmp.get(r.j.journalId.disciplineId), r.report) }))
    .filter((x): x is { r: RowData; c: Comparison } => !!x.c)
    .sort((a, b) => diffOf(b.c.student, b.c.klass) - diffOf(a.c.student, a.c.klass) || a.r.j.name.localeCompare(b.r.j.name, "lv"));
  const { max } = bounds(scale);
  const overall = !!total?.values;
  // Class places are by the plain average, unlike the weighted figure above.
  const plain = scale === "numeric" && rows.some((r) => r.weighted != null);
  const head = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-40 flex-1">
        {overall && (
          <h3 id="rank-all" className="text-sm font-medium text-muted-foreground">
            Visi priekšmeti kopā
          </h3>
        )}
        {plain && <p className="text-xs text-muted-foreground">Salīdzinātas parastās vidējās, ne svērtās.</p>}
      </div>
      {setScale && (
        <span className="shrink-0">
          <ScaleSwitch value={scale} onChange={setScale} />
        </span>
      )}
    </div>
  );
  if (!total && !list.length)
    return (
      <div className="grid gap-4">
        {head}
        <Empty title={scale === "percent" ? "Šajā periodā klasei nav procentu vērtējumu." : "Šajā periodā klasei nav atzīmju."} />
      </div>
    );

  return (
    <div className="grid gap-10">
      <section aria-labelledby={overall ? "rank-all" : undefined} className="grid gap-2 empty:hidden">
        {(setScale || overall || plain) && head}
        {overall && <RankBars c={total!} scale={scale} />}
      </section>
      {list.length > 0 && (
        <section aria-labelledby="rank-subj">
          <h3 id="rank-subj" className="mb-1 text-sm font-medium text-muted-foreground">
            {said("Tu un klase", "Bērns un klase")} katrā priekšmetā
          </h3>
          <ul className="divide-y">
            {list.map(({ r, c }) => (
              <li key={subjectSlug(r.j)} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 sm:gap-x-5 isolate before:absolute before:inset-x-0 before:inset-y-0.5 before:-z-10 before:rounded-lg hover:before:bg-accent sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_14rem] sm:px-2">
                <button type="button" onClick={() => onOpen(subjectSlug(r.j))} className="flex min-w-0 items-center gap-2.5 text-left font-medium after:absolute after:inset-0 max-[359px]:col-span-2">
                  <SubjectDot name={r.j.name} />
                  <span className="line-clamp-2 leading-snug">{r.j.name}</span>
                </button>
                <div aria-hidden className="relative h-3 rounded-r-[4px] bg-muted max-sm:order-last max-sm:col-span-2">
                  <div className="h-full rounded-r-[4px] bg-primary" style={{ width: `${Math.min(100, (c.student / max) * 100)}%` }} />
                  <div className="absolute -inset-y-1 -ml-0.5 w-1 rounded-full bg-foreground ring-2 ring-card" style={{ left: `${Math.min(100, (c.klass / max) * 100)}%` }} />
                </div>
                <div className="grid max-[359px]:col-span-2 max-[359px]:justify-end grid-cols-[3.5rem_4.25rem_4rem] items-baseline gap-x-1 sm:grid-cols-[4rem_4.75rem_4.25rem] sm:gap-x-2 justify-items-end text-sm tabular-nums">
                  <span className="font-semibold">{fmtAvg(c.student, scale)}</span>
                  <Delta from={c.klass} to={c.student} scale={scale} className="text-xs" />
                  <span className="text-muted-foreground">
                    {c.place ? `${c.place}. no ${c.classSize}` : ""}
                    <span className="visually-hidden">, klases vidējā {fmtAvg(c.klass, scale)}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex flex-wrap gap-x-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-4 rounded-r-[4px] bg-primary" />
              {said("tava vidējā", "bērna vidējā")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-3.5 w-1 rounded-full bg-foreground" />
              klases vidējā
            </span>
            <span>Labajā pusē: starpība ar klasi un {said("tava", "bērna")} vieta.</span>
          </p>
        </section>
      )}
    </div>
  );
}
