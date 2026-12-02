import { cn } from "@/lib/utils";
import { fmtNum, fullDate, num, time } from "../../lib/format";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Subject } from "../../ui/Card";
import { Mark } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { Modal } from "../../ui/Modal";
import { Rich } from "../../ui/Rich";
import { ErrorState, Loading } from "../../ui/States";
import { daysFromToday, SOON_DAYS, untilLabel, useEvaluation, useTestReport } from "./data";
import type { EvaluationDetail, PastTest, TestReport, UpcomingTest } from "./types";

/** Details of an upcoming or a past test. */
export function TestSheet({ upcoming, past, onClose }: { upcoming?: UpcomingTest; past?: PastTest; onClose: () => void }) {
  const t = upcoming ?? past;
  useSubjectColors();
  return (
    <Modal open={!!t} onClose={onClose} title={t && <Subject name={t.subject} />} description={upcoming ? <When date={upcoming.date} /> : past && fullDate(past.date)}>
      <div className="grid gap-6" style={t && subjectStyle(t.subject)}>
        {upcoming && <UpcomingDetail t={upcoming} />}
        {past && <PastDetail t={past} />}
      </div>
    </Modal>
  );
}

function When({ date }: { date: string }) {
  const when = untilLabel(date);
  return (
    <>
      {fullDate(date)}, {daysFromToday(date) <= SOON_DAYS ? <Mark>{when}</Mark> : when}
    </>
  );
}

type Fact = [string, React.ReactNode];

function Facts({ items }: { items: Fact[] }) {
  return (
    <dl className="border-t">
      {items.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 border-b py-2.5">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Topic({ text, missing }: { text: UpcomingTest["description"]; missing: string }) {
  return (
    <section>
      <h3 className="mb-1.5">Tēma</h3>
      {text?.text || text?.attachments?.length ? <Rich html={text.text} attachments={text.attachments} /> : <p className="text-muted-foreground">{missing}</p>}
    </section>
  );
}

function UpcomingDetail({ t }: { t: UpcomingTest }) {
  const facts: Fact[] = [];
  if (t.lessonNumber) facts.push(["Stunda", `${t.lessonNumber}. stunda`]);
  if (t.teachers.length) facts.push([t.teachers.length > 1 ? "Skolotāji" : "Skolotājs", t.teachers.join(", ")]);
  return (
    <>
      <Topic text={t.description} missing="Skolotājs tēmu nav norādījis." />
      {!!facts.length && <Facts items={facts} />}
      {t.lastModification && (
        <p className="text-sm text-muted-foreground">
          Grafikā ierakstīja {t.lastModification.authorName}, {fullDate(t.lastModification.timeModified).toLowerCase()} {time(t.lastModification.timeModified)}.
        </p>
      )}
    </>
  );
}

function PastDetail({ t }: { t: PastTest }) {
  const ev = useEvaluation(t.grade?.id);
  const d = ev.data;
  const weight = num(d?.evaluation.evaluationWeight);
  const facts: Fact[] = [];
  if (t.lessonNumber) facts.push(["Stunda", `${t.lessonNumber}. stunda`]);
  if (d?.evaluation.authorName) facts.push(["Vērtēja", d.evaluation.authorName]);
  if (weight) facts.push(["Svars vidējā atzīmē", `${fmtNum(weight, 0)}%`]);
  return (
    <>
      {t.grade ? (
        <div className="flex items-center gap-4">
          <Grade value={t.grade.value} test size="lg" label="Vērtējums" />
          <div className="min-w-0">
            <p className="font-semibold">{t.grade.valueFullName ?? t.typeName}</p>
            {t.grade.valueFullName && <p className="text-muted-foreground">{t.typeName}</p>}
          </div>
        </div>
      ) : (
        <p className="rounded-lg bg-muted px-4 py-3 text-muted-foreground">Vērtējums vēl nav ielikts.</p>
      )}
      {t.grade && ev.isPending && <Loading lines={3} />}
      {ev.isError && <ErrorState error={ev.error} retry={() => ev.refetch()} />}
      {d?.evaluation.testNotes && (
        <section>
          <h3 className="mb-1.5">Skolotāja piezīmes</h3>
          <p>{d.evaluation.testNotes}</p>
        </section>
      )}
      {!!d?.statistics?.chartItems?.length && <ClassResults stats={d.statistics} />}
      {d?.lesson.testId && <Report testId={d.lesson.testId} />}
      <Topic text={t.topic} missing="Tēma nav norādīta." />
      {!!facts.length && <Facts items={facts} />}
    </>
  );
}

/** Everyone's grades from best to worst, yours marked. */
function ClassResults({ stats }: { stats: NonNullable<EvaluationDetail["statistics"]> }) {
  return (
    <section>
      <h3 className="mb-1.5">Klasē</h3>
      <p>
        {stats.averageClassEvaluation && (
          <>
            Vidējā atzīme <b className="tabular-nums">{stats.averageClassEvaluation}</b>.{" "}
          </>
        )}
        {stats.studentPlace > 0 && (
          <>
            Tu esi <b className="tabular-nums">{stats.studentPlace}.</b> vietā no {stats.chartItems.length}.
          </>
        )}
      </p>
      <ol className="mt-3 flex flex-wrap gap-1.5" aria-label="Klases vērtējumi no labākā">
        {stats.chartItems.map((g, i) => {
          const mine = i === stats.indexOfStudentEvaluation;
          const value = fmtNum(g, g % 1 ? 1 : 0);
          return (
            <li key={i} className={cn("rounded-[9px]", mine && "ring-2 ring-foreground ring-offset-2 ring-offset-card")}>
              <Grade value={value} size="sm" />
              {mine && <span className="sr-only">, tavējais</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Per-question analysis, available for some tests (E-klase Pluss). */
function Report({ testId }: { testId: number }) {
  const q = useTestReport(testId);
  if (q.isPending) return <Loading lines={3} />;
  if (q.isError) return null; // Not every test has a report; nothing useful to say.
  const r: TestReport = q.data;
  const items = r.testQuestionReportItems ?? [];
  return (
    <section aria-labelledby="report-h">
      <h3 id="report-h" className="mb-1.5">
        Darba analīze
      </h3>
      <p>
        <b className="tabular-nums">
          {r.totals.pointsOfStudent} no {r.totals.maxTestPoints}
        </b>{" "}
        punktiem ({r.studentPointPercentage}). Klasē vidēji {r.totals.averageClassPoints} punkti ({r.averageClassPointPercentage}).
      </p>
      {!!items.length && (
        <>
          <ol className="mt-4 grid gap-4">
            {items.map((it) => {
              const max = num(it.maxPoints) ?? 0;
              const pct = (v: string) => (max ? Math.min(100, ((num(v) ?? 0) / max) * 100) : 0);
              return (
                <li key={it.orderNumber}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="min-w-0 wrap-anywhere">
                      {it.orderNumber}. {it.questionText}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {it.pointsOfStudent}/{it.maxPoints}
                    </span>
                  </div>
                  <div
                    className="relative mt-2 h-1.5 rounded-full bg-muted"
                    role="img"
                    aria-label={`Tev ${it.pointsOfStudent} no ${it.maxPoints} punktiem, klasē vidēji ${it.classAveragePoints}`}
                    title={`Klasē vidēji ${it.classAveragePoints}`}
                  >
                    <span className="absolute inset-y-0 left-0 rounded-full bg-(--subj)" style={{ width: `${pct(it.pointsOfStudent)}%` }} />
                    <span className="absolute -inset-y-1 -ml-px w-0.5 bg-foreground ring-1 ring-card" style={{ left: `${pct(it.classAveragePoints)}%` }} />
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="mt-4 text-sm text-muted-foreground">Josla rāda tavus punktus, svītra klases vidējo.</p>
        </>
      )}
    </section>
  );
}
