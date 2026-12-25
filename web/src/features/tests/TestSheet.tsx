import { said } from "../../lib/children";
import { fmtWeight, parseWeight } from "../../lib/weights";
import { cn } from "@/lib/utils";
import { fmtNum, fullDate, num, time } from "../../lib/format";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Subject } from "../../ui/Card";
import { Mark } from "../../ui/Controls";
import { Grade, WeightBadge } from "../../ui/Grade";
import { Modal } from "../../ui/Modal";
import { Rich } from "../../ui/Rich";
import { ErrorState, Loading } from "../../ui/States";
import { daysFromToday, SOON_DAYS, untilLabel, useEvaluation, useTestReport } from "./data";
import { gradeClass } from "../grades/shared";
import { ClassChart } from "../grades/ClassChart";
import { scaleOf } from "../grades/stats";
import { TestQuestions, TestResults } from "../grades/TestReportView";
import { StudyPlan } from "./StudyPlan";
import { AddEvent } from "../calendar/AddEvent";
import { testEvent } from "../calendar/sync";
import { useBells } from "../../lib/local";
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
  const bells = useBells();
  const facts: Fact[] = [];
  if (t.lessonNumber) facts.push(["Stunda", `${t.lessonNumber}. stunda`]);
  if (t.teachers.length) facts.push([t.teachers.length > 1 ? "Skolotāji" : "Skolotājs", t.teachers.join(", ")]);
  return (
    <>
      <Topic text={t.description} missing="Skolotājs tēmu nav norādījis." />
      <StudyPlan key={t.key} t={t} />
      <section className="grid">
        <h3 className="mb-1.5">Kalendārs</h3>
        <AddEvent key={t.key} suggested={testEvent(t, bells)} file="parbaudes-darbs.ics" />
      </section>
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
  const weight = parseWeight(d?.evaluation.evaluationWeight);
  const facts: Fact[] = [];
  if (t.lessonNumber) facts.push(["Stunda", `${t.lessonNumber}. stunda`]);
  if (d?.evaluation.authorName) facts.push(["Vērtēja", d.evaluation.authorName]);
  if (weight) facts.push(["Svars gala vērtējumā", fmtWeight(weight)]);
  return (
    <>
      {t.grade ? (
        <div className="flex items-center gap-4">
          <Grade value={t.grade.value} test size="lg" label="Vērtējums" />
          <div className="min-w-0">
            <p className="font-semibold">{t.grade.valueFullName ?? t.typeName}</p>
            {t.grade.valueFullName && <p className="text-muted-foreground">{t.typeName}</p>}
            {weight != null && (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                <WeightBadge weight={weight} />
                no gala vērtējuma
              </p>
            )}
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
      {d && <Results d={d} />}
      <Topic text={t.topic} missing="Tēma nav norādīta." />
      {!!facts.length && <Facts items={facts} />}
    </>
  );
}

/**
 * Your result next to the class's (when the test has a report and more than you are marked), everyone's result as a chart,
 * then each question, which opens to show everyone's points on it.
 */
function Results({ d }: { d: EvaluationDetail }) {
  const report = useTestReport(d.lesson.testId);
  // Not every test has a report; a failed one just leaves it out.
  const klass = gradeClass(d, report.isError ? undefined : (report.data ?? undefined));
  const stats = klass.stats;
  const r: TestReport | undefined = klass.report ?? undefined;
  const avg = num(stats?.averageClassEvaluation);
  return (
    <>
      {r && (
        <section>
          <h3 className="mb-2">Rezultāts</h3>
          <TestResults r={r} />
        </section>
      )}
      {stats && (
        <section>
          <h3 className="mb-1.5">Klasē</h3>
          <p>
            {!r && stats.averageClassEvaluation && (
              <>
                Vidējā atzīme <b className="tabular-nums">{stats.averageClassEvaluation}</b>.{" "}
              </>
            )}
            {stats.studentPlace > 0 && (
              <>
                {said("Tu esi", "Bērns ir")} <b className="tabular-nums">{stats.studentPlace}.</b> vietā no {stats.chartItems.length}.
              </>
            )}
          </p>
          <div className="mt-3">
            <ClassChart grades={stats.chartItems} mineIndex={stats.indexOfStudentEvaluation} average={avg} percent={scaleOf(d.evaluation.value) === "percent"} report={r} />
          </div>
        </section>
      )}
      {d.lesson.testId && report.isPending && <Loading lines={3} />}
      {report.isError && <ErrorState error={report.error} retry={() => report.refetch()} />}
      {!!r?.testQuestionReportItems?.length && (
        <section>
          <h3 className="mb-1.5">Uzdevumi</h3>
          <TestQuestions r={r} />
        </section>
      )}
    </>
  );
}
