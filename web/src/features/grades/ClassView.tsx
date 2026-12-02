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
export function ClassView({ rows, ratings, pending, scale, onOpen }: { rows: RowData[]; ratings: RatingsEntry[] | null | undefined; pending: boolean; scale: Scored; onOpen: (slug: string) => void }) {
  if (pending || rows.some((r) => r.pending)) return <Loading lines={8} />;
  const total = ratingTotals(ratings, scale);
  const cmp = ratingsByDiscipline(ratings);
  const list = rows
    .map((r) => ({ r, c: compareOn(scale, cmp.get(r.j.journalId.disciplineId), r.report) }))
    .filter((x): x is { r: RowData; c: Comparison } => !!x.c)
    .sort((a, b) => diffOf(b.c.student, b.c.klass) - diffOf(a.c.student, a.c.klass) || a.r.j.name.localeCompare(b.r.j.name, "lv"));
  if (!total && !list.length) return <Empty title={scale === "percent" ? "Šajā periodā klasei nav procentu vērtējumu." : "Šajā periodā klasei nav atzīmju."} />;
  const { max } = bounds(scale);

  return (
    <div className="grid gap-10">
      {total?.values && (
        <section aria-labelledby="rank-all">
          <h3 id="rank-all" className="mb-2 text-sm font-medium text-muted-foreground">
            Visi priekšmeti kopā
          </h3>
          <RankBars c={total} scale={scale} />
        </section>
      )}
      {list.length > 0 && (
        <section aria-labelledby="rank-subj">
          <h3 id="rank-subj" className="mb-1 text-sm font-medium text-muted-foreground">
            Tu un klase katrā priekšmetā
          </h3>
          <ul className="divide-y">
            {list.map(({ r, c }) => (
              <li key={subjectSlug(r.j)} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 sm:gap-x-5 hover:bg-accent sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_14rem] sm:px-2">
                <button type="button" onClick={() => onOpen(subjectSlug(r.j))} className="flex min-w-0 items-center gap-2.5 text-left font-medium after:absolute after:inset-0">
                  <SubjectDot name={r.j.name} />
                  <span className="line-clamp-2 leading-snug">{r.j.name}</span>
                </button>
                <div aria-hidden className="relative h-3 rounded-r-[4px] bg-muted max-sm:order-last max-sm:col-span-2">
                  <div className="h-full rounded-r-[4px] bg-primary" style={{ width: `${Math.min(100, (c.student / max) * 100)}%` }} />
                  <div className="absolute -inset-y-1 -ml-0.5 w-1 rounded-full bg-foreground ring-2 ring-card" style={{ left: `${Math.min(100, (c.klass / max) * 100)}%` }} />
                </div>
                <div className="grid grid-cols-[3.5rem_4.25rem_4rem] items-baseline gap-x-1 sm:grid-cols-[4rem_4.75rem_4.25rem] sm:gap-x-2 justify-items-end text-sm tabular-nums">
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
              tava vidējā
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-3.5 w-1 rounded-full bg-foreground" />
              klases vidējā
            </span>
            <span>Labajā pusē: starpība ar klasi un tava vieta.</span>
          </p>
        </section>
      )}
    </div>
  );
}
