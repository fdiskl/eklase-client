import { cn } from "@/lib/utils";
import { said } from "../../lib/children";
import { num } from "../../lib/format";
import { Chevron } from "../../ui/Controls";
import { ClassChart } from "./ClassChart";

/** What both grades/ and tests/ get from /test-reports/{id}; each types the full report itself. */
export interface ReportShape {
  evaluationType: string;
  studentEvaluation: string;
  studentPointPercentage: string;
  averageClassPointPercentage: string;
  averageClassEvaluation: string;
  totals: { maxTestPoints: string; pointsOfStudent: string; averageClassPoints: string } | null;
  evaluationScaleItems: { evaluationValue: string; points: string; percent: string }[] | null;
  testQuestionReportItems:
    | { orderNumber: number; questionText: string; maxPoints: string; pointsOfStudent: string; classAveragePoints: string; chartItems: { value: string; isCurrentUser: boolean }[] | null }[]
    | null;
  /** Ours: no class side to show (see grades/shared.ts), so only the student's own figures. */
  noClass?: boolean;
}

function Stat({ label, value, of }: { label: string; value: string; of?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-xl font-semibold tabular-nums">
        {value || "–"}
        {of && <span className="text-sm font-normal text-muted-foreground"> / {of}</span>}
      </dd>
    </div>
  );
}

/** Points short of the next grade on this test's own scale; null when there's no scale or you already have the top. */
export function toNextGrade(r: ReportShape) {
  const mine = num(r.totals?.pointsOfStudent);
  const grade = num(r.studentEvaluation);
  if (mine == null || grade == null || r.evaluationType === "Percent") return null;
  const next = (r.evaluationScaleItems ?? [])
    .map((x) => ({ grade: num(x.evaluationValue), points: num(x.points), percent: x.percent }))
    .filter((x): x is { grade: number; points: number; percent: string } => x.grade != null && x.points != null && x.grade > grade)
    .sort((a, b) => a.grade - b.grade)[0];
  return next ? { ...next, missing: Math.max(0, next.points - mine) } : null;
}

const pts = (n: number) => n.toLocaleString("lv-LV", { maximumFractionDigits: 2 });
const pointsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "punkts" : "punkti");

/** Your grade, points and percentage next to the class averages, as two cards. */
export function TestResults({ r }: { r: ReportShape }) {
  const t = r.totals;
  const grade = r.evaluationType !== "Percent";
  const card = (title: string, mark: string, points: string | undefined, pct: string, mine: boolean) => (
    <section className={cn("rounded-xl border p-4", mine && "border-transparent bg-[color-mix(in_srgb,var(--subj,var(--primary))_12%,var(--card))]")}>
      <h4 className="mb-2 text-sm font-semibold">{title}</h4>
      <dl className={cn("grid gap-3", grade ? "grid-cols-3" : "grid-cols-2")}>
        {grade && <Stat label="Atzīme" value={mark} />}
        <Stat label="Punkti" value={points ?? ""} of={mine ? t?.maxTestPoints : undefined} />
        <Stat label="Procenti" value={pct} />
      </dl>
    </section>
  );
  const next = toNextGrade(r);
  const top = grade && !next && (r.evaluationScaleItems ?? []).length > 0;
  return (
    <>
      <div className={cn("grid gap-3", !r.noClass && "sm:grid-cols-2")}>
        {card(said("Tu", "Bērns"), r.studentEvaluation, t?.pointsOfStudent, r.studentPointPercentage, true)}
        {!r.noClass && card("Klasē vidēji", r.averageClassEvaluation, t?.averageClassPoints, r.averageClassPointPercentage, false)}
      </div>
      {next && (
        <p className="mt-3 text-sm text-muted-foreground">
          Līdz atzīmei <b className="text-foreground">{next.grade}</b> pietrūka{" "}
          <b className="text-foreground tabular-nums">
            {pts(next.missing)} {pointsWord(next.missing)}
          </b>
          .
        </p>
      )}
      {top && <p className="mt-3 text-sm text-muted-foreground">Augstākā iespējamā atzīme.</p>}
    </>
  );
}

/** One row per question; open it to see everyone's points on it. */
export function TestQuestions({ r }: { r: ReportShape }) {
  const qs = [...(r.testQuestionReportItems ?? [])].sort((a, b) => a.orderNumber - b.orderNumber);
  if (!qs.length) return null;
  return (
    <ol className="divide-y border-y">
      {qs.map((q) => {
        const max = num(q.maxPoints) ?? 0;
        const share = (v: string) => (max ? Math.min(100, ((num(v) ?? 0) / max) * 100) : 0);
        const items = q.chartItems ?? [];
        return (
          <li key={q.orderNumber}>
            <details className="group">
              <summary className="-mx-2 flex cursor-pointer list-none items-start gap-3 rounded-lg px-2 py-3 hover:bg-accent [&::-webkit-details-marker]:hidden">
                <span aria-hidden className="mt-0.5 text-muted-foreground transition-transform group-open:rotate-90">
                  <Chevron />
                </span>
                <span className="w-6 shrink-0 text-muted-foreground tabular-nums">{q.orderNumber}.</span>
                <span className="min-w-0 flex-1 text-[0.9375rem] leading-snug wrap-anywhere">{q.questionText}</span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block text-sm">
                    <b>{q.pointsOfStudent}</b>
                    <span className="text-muted-foreground"> / {q.maxPoints}</span>
                  </span>
                  <span className="relative mt-1.5 ml-auto block h-1 w-16 rounded-full bg-muted" aria-hidden>
                    <span className="absolute inset-y-0 left-0 rounded-full bg-foreground/70" style={{ width: `${share(q.pointsOfStudent)}%` }} />
                    {!r.noClass && <span className="absolute -inset-y-1 -ml-px w-0.5 bg-muted-foreground ring-1 ring-card" style={{ left: `${share(q.classAveragePoints)}%` }} />}
                  </span>
                  {!r.noClass && <span className="mt-1 block text-xs text-muted-foreground">klasē {q.classAveragePoints}</span>}
                </span>
              </summary>
              <div className="pb-4 pl-9">
                {items.length > 1 && !r.noClass ? (
                  <ClassChart
                    compact
                    grades={[]}
                    mineIndex={-1}
                    average={null}
                    percent
                    points={max || undefined}
                    report={{ chartItems: items, evaluationScaleItems: null, averageClassPointPercentage: String(share(q.classAveragePoints)) }}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">Klases rezultātu šim uzdevumam nav.</p>
                )}
              </div>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
