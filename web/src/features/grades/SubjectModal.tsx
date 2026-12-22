import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { said } from "../../lib/children";
import { dayMonthShort, plural, weekdayShort } from "../../lib/format";
import { fmtWeight, useWeights } from "../../lib/weights";
import { Grade, WeightBadge } from "../../ui/Grade";
import { Modal } from "../../ui/Modal";
import { Empty, ErrorState, Loading } from "../../ui/States";
import { Calculator } from "./Calculator";
import { ScaleSwitch } from "./ClassView";
import { compareOn, gradesOf, ratingsByDiscipline, useJournalReport, useJournals, useRatings, useSelectedPeriod, type GradeEntry } from "./data";
import { Figure } from "./Delta";
import { useGradeParam, useGradePreload } from "./GradeSheet";
import { LineChart } from "./LineChart";
import { useModalParam, useViewParam } from "./params";
import { useShowPlainAvg } from "./prefs";
import { RankBars } from "./RankBars";
import { averages, trend, weightedItems, weightedMean, type Scored } from "./stats";
import { plainText } from "./text";
import type { Journal } from "./types";

export const useSubjectParam = () => useModalParam("s", ["t"]);

const SCALES: Scored[] = ["numeric", "percent"];

/** One subject: its grades, your place in the class, and the calculator. Open subject in `?s=`, tab in `?t=`. */
export function SubjectModal() {
  const { value, close } = useSubjectParam();
  // Keep the last subject on screen while the dialog fades out.
  const [id, setId] = useState(value);
  if (value && value !== id) setId(value);
  const journals = useJournals();
  const period = useSelectedPeriod();
  const journal = journals.data?.find((j) => String(j.journalId.disciplineId) === id);
  const teachers = (journal?.journalTeachers ?? []).map((t) => `${t.firstName} ${t.lastName}`).join(", ");
  const description = [teachers, period.selected?.label.toLocaleLowerCase("lv")].filter(Boolean).join("; ");

  return (
    <Modal open={value != null} onClose={close} size="lg" title={journal?.name ?? "Priekšmets"} description={journal ? description : undefined} className="h-[88dvh] flat:h-[calc(100dvh-1rem)]">
      {journals.isPending || period.isPending ? (
        <Loading lines={8} />
      ) : journals.isError ? (
        <ErrorState error={journals.error} retry={() => journals.refetch()} />
      ) : !journal ? (
        <Empty title={said("Šāda priekšmeta tavā žurnālu sarakstā nav.", "Šāda priekšmeta šī bērna žurnālu sarakstā nav.")} hint="Varbūt saite ir no cita mācību gada." />
      ) : (
        <Body key={id} journal={journal} />
      )}
    </Modal>
  );
}

function Body({ journal }: { journal: Journal }) {
  const period = useSelectedPeriod();
  const report = useJournalReport(journal, period.selected);
  const ratings = useRatings(period.selected);
  const [tab, setTab] = useViewParam("t");
  const [, openGrade] = useGradeParam();
  const [classScale, setClassScale] = useState<Scored | null>(null);
  const weights = useWeights(gradesOf(report.data));
  const showPlain = useShowPlainAvg();

  if (report.isPending) return <Loading lines={8} />;
  if (report.isError) return <ErrorState error={report.error} retry={() => report.refetch()} />;

  const grades = gradesOf(report.data);
  const avg = averages(grades);
  const wItems = weightedItems(grades, weights.map);
  const weighted = wItems ? weightedMean(wItems) : null;
  const weightSum = wItems?.reduce((a, x) => a + x.w, 0) ?? 0;
  const cmp = ratingsByDiscipline(ratings.data).get(journal.journalId.disciplineId);
  const hasWeighted = weighted != null || !!cmp?.weighted;
  const weightedKlass = cmp?.weighted?.klass ?? report.data.charts?.weightedChartData?.averageClassEvaluation?.value;
  // Wait for ratings before falling back to the journal's chart, so class numbers don't jump.
  const compare = (s: Scored) => (ratings.isPending ? undefined : compareOn(s, cmp, report.data));
  const ranked = SCALES.filter((s) => compare(s)?.values);
  const scale = classScale && ranked.includes(classScale) ? classScale : ranked[0];
  const p = period.selected!;

  return (
    <Tabs value={tab === "klase" && ranked.length ? "klase" : tab === "kalkulators" ? "kalkulators" : "vertejumi"} onValueChange={(t) => setTab(t === "vertejumi" ? null : t)} className="gap-5">
      <TabsList className="pointer-coarse:h-11.5! [&>button]:px-3 pointer-coarse:[&>button]:px-4 max-[359px]:[&>button]:px-3">
        <TabsTrigger value="vertejumi">Vērtējumi</TabsTrigger>
        {ranked.length > 0 && <TabsTrigger value="klase">Klasē</TabsTrigger>}
        <TabsTrigger value="kalkulators">Kalkulators</TabsTrigger>
      </TabsList>

      <TabsContent value="vertejumi">
        {!grades.length ? (
          <Empty title="Šajā periodā šajā priekšmetā atzīmju nav." hint="Citu periodu vari izvēlēties Atzīmju lapā." />
        ) : (
          <div className="grid gap-8">
            <div className="grid gap-3">
              <div className="flex flex-wrap gap-x-12 gap-y-4">
                {weighted != null ? (
                  <Figure label="Svērtā vidējā" value={weighted} scale="numeric" klass={weightedKlass} note={`Darbi ar svaru kopā ${fmtWeight(weightSum)} no gala vērtējuma`} />
                ) : (
                  cmp?.weighted && <Figure label="Svērtā vidējā" value={cmp.weighted.student} scale="numeric" klass={cmp.weighted.klass} />
                )}
                {SCALES.map(
                  (s) =>
                    avg[s] != null &&
                    // The plain 1–10 mean is secondary to the weighted one: shown only when asked for (or when there is no weighted one).
                    (s !== "numeric" || showPlain || !hasWeighted) && (
                      <Figure key={s} label={s === "numeric" ? `Vidējā no ${plural(avg.numericCount, "atzīmes", "atzīmēm")}` : `Vidējā no ${plural(avg.percentCount, "procentu vērtējuma", "procentu vērtējumiem")}`} value={avg[s]} scale={s} klass={compare(s)?.klass} />
                    ),
                )}
              </div>
              {avg.numeric == null && avg.percent == null && <p className="text-muted-foreground">Vērtējumi ir bez skaitļa, tāpēc vidējās nav.</p>}
            </div>
            {SCALES.map((s) => {
              const gs = grades.filter((g) => g.scale === s);
              if (!gs.length) return null;
              const title = s === "numeric" ? "Atzīmes laika gaitā" : "Procenti laika gaitā";
              // The weighted line once all the weights are known; the plain one, named so, until then.
              const kind = s !== "numeric" || !hasWeighted ? undefined : weighted != null ? "weighted" : "plain";
              const line = kind === "weighted" ? trend([gs], s, weights.map) : trend([gs], s);
              const klass = kind === "weighted" ? weightedKlass : compare(s)?.klass;
              return (
                <section key={s}>
                  <h3 className="mb-1">{title}</h3>
                  {kind === "weighted" && gs.some((g) => !g.isWeighted) && <p className="mb-1 text-sm text-muted-foreground">Līnija ir svērtā vidējā, tajā skaitās tikai atzīmes ar svaru.</p>}
                  {kind === "plain" && <p className="mb-1 text-sm text-muted-foreground">Līnija ir parastā vidējā (visas atzīmes ar vienādu svaru), tāpēc tā atšķiras no svērtās.</p>}
                  <LineChart kind={kind} label={title} scale={s} from={p.from} to={p.to} avg={line} classAvg={klass} grades={gs} onPick={openGrade} />
                </section>
              );
            })}
            <section>
              <h3 className="mb-1">Visi vērtējumi</h3>
              <GradeList grades={[...grades].reverse()} onOpen={openGrade} weights={weights.map} />
            </section>
          </div>
        )}
      </TabsContent>

      {scale && (
        <TabsContent value="klase">
          <div className="grid gap-5">
            {ranked.length > 1 && (
              <div>
                <ScaleSwitch value={scale} onChange={setClassScale} />
              </div>
            )}
            {hasWeighted && scale === "numeric" && <p className="text-sm text-muted-foreground">Salīdzinātas parastās vidējās, ne svērtās.</p>}
            <RankBars key={scale} c={compare(scale)!} scale={scale} />
          </div>
        </TabsContent>
      )}

      <TabsContent value="kalkulators">
        <Calculator key={p.key} subject={journal.journalId.disciplineId} grades={grades} weights={weights.map} weightsPending={weights.pending} />
      </TabsContent>
    </Tabs>
  );
}

export function GradeList({ grades, onOpen, subjectOf, weights: known }: { grades: GradeEntry[]; onOpen: (id: number) => void; subjectOf?: (g: GradeEntry) => string; weights?: Map<number, number> }) {
  const preload = useGradePreload();
  return (
    <ul className="divide-y">
      {grades.map((g) => {
        const topic = plainText(g.topic);
        return (
          <li key={g.id}>
            <button type="button" onClick={() => onOpen(g.id)} {...preload(g.id)} className="relative isolate flex min-h-14 w-full items-center gap-3 py-2 text-left before:absolute before:inset-x-0 before:inset-y-0.5 before:-z-10 before:rounded-lg hover:before:bg-accent sm:px-2">
              <span className="flex w-14 shrink-0 justify-center">
                <Grade value={g.value} test={g.isTest} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm">{subjectOf ? <b className="font-medium">{subjectOf(g)}</b> : topic || "Tēma nav ierakstīta"}</span>
                {subjectOf && topic && <span className="line-clamp-1 text-sm text-muted-foreground">{topic}</span>}
                {!subjectOf && <span className="text-xs text-muted-foreground">{g.lessonType}</span>}
              </span>
              {/* Phones stack the weight under the date, leaving the topic its width. */}
              <span className="flex shrink-0 flex-col-reverse items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                {g.isWeighted && <WeightBadge id={g.id} weighted weight={known?.get(g.id)} />}
                <span className="text-sm text-muted-foreground tabular-nums">
                  {weekdayShort(g.date)}, {dayMonthShort(g.date)}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
