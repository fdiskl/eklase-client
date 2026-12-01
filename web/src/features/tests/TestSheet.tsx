import { fmtNum, fullDate, num, time } from "../../lib/format";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Mark } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { Rich } from "../../ui/Rich";
import { Sheet } from "../../ui/Sheet";
import { Loading } from "../../ui/States";
import { daysFromToday, SOON_DAYS, untilLabel, useEvaluation, useTestReport } from "./data";
import type { PastTest, TestReport, UpcomingTest } from "./types";
import s from "./Tests.module.css";

/** Detail sheet for an upcoming or a past test. */
export function TestSheet({ upcoming, past, onClose }: { upcoming?: UpcomingTest; past?: PastTest; onClose: () => void }) {
  const t = upcoming ?? past;
  useSubjectColors();
  return (
    <Sheet open={!!t} onClose={onClose} title={t?.subject ?? ""}>
      <div style={t ? subjectStyle(t.subject) : undefined}>
        {upcoming && <UpcomingDetail t={upcoming} />}
        {past && <PastDetail t={past} />}
      </div>
    </Sheet>
  );
}

function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className={s.facts}>
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function UpcomingDetail({ t }: { t: UpcomingTest }) {
  const soon = daysFromToday(t.date) <= SOON_DAYS;
  const when = untilLabel(t.date);
  return (
    <>
      <p className={s.when}>
        {fullDate(t.date)}, {soon ? <Mark>{when}</Mark> : when}
      </p>
      <Facts
        items={[
          ["Veids", "Pārbaudes darbs"],
          ...(t.lessonNumber ? [["Stunda", `${t.lessonNumber}. stunda`] as [string, string]] : []),
          ...(t.teachers.length ? [[t.teachers.length > 1 ? "Skolotāji" : "Skolotājs", t.teachers.join(", ")] as [string, string]] : []),
        ]}
      />
      <h3 className={s.h3}>Tēma</h3>
      {t.description?.text || t.description?.attachments?.length ? (
        <Rich html={t.description.text} attachments={t.description.attachments} />
      ) : (
        <p className={s.muted}>Skolotājs tēmu nav norādījis.</p>
      )}
      {t.lastModification && (
        <p className={s.footnote}>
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
  return (
    <>
      <div className={s.gradeHead}>
        {t.grade ? <Grade value={t.grade.value} test size="lg" label="Vērtējums" /> : <span className={s.noGradeLg} />}
        <div>
          <p className={s.when}>{fullDate(t.date)}</p>
          <p className={s.muted}>{t.grade ? (t.grade.valueFullName ?? t.typeName) : "Vērtējums vēl nav ielikts."}</p>
        </div>
      </div>
      <Facts
        items={[
          ["Veids", t.typeName],
          ...(t.lessonNumber ? [["Stunda", `${t.lessonNumber}. stunda`] as [string, string]] : []),
          ...(d?.evaluation.authorName ? [["Vērtēja", d.evaluation.authorName] as [string, string]] : []),
          ...(weight ? [["Svars vidējā atzīmē", `${fmtNum(weight, 0)}%`] as [string, string]] : []),
          ...(d?.statistics?.averageClassEvaluation ? [["Klases vidējais", d.statistics.averageClassEvaluation] as [string, string]] : []),
          ...(d?.statistics?.chartItems?.length
            ? [["Vieta klasē", `${d.statistics.studentPlace}. no ${d.statistics.chartItems.length}`] as [string, string]]
            : []),
        ]}
      />
      {t.grade && ev.isPending && <Loading lines={2} />}
      {d?.evaluation.testNotes && (
        <>
          <h3 className={s.h3}>Skolotāja piezīmes</h3>
          <p>{d.evaluation.testNotes}</p>
        </>
      )}
      <h3 className={s.h3}>Tēma</h3>
      {t.topic?.text || t.topic?.attachments?.length ? <Rich html={t.topic.text} attachments={t.topic.attachments} /> : <p className={s.muted}>Tēma nav norādīta.</p>}
      {d?.lesson.testId && <Report testId={d.lesson.testId} />}
    </>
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
    <section className={s.report} aria-labelledby="report-h">
      <h3 id="report-h" className={s.h3}>
        Darba analīze
      </h3>
      <p>
        <b className="tnum">
          {r.totals.pointsOfStudent} no {r.totals.maxTestPoints}
        </b>{" "}
        punktiem ({r.studentPointPercentage}). Klasē vidēji {r.totals.averageClassPoints} punkti ({r.averageClassPointPercentage}).
      </p>
      {!!items.length && (
        <ol className={s.questions}>
          {items.map((it) => {
            const max = num(it.maxPoints) ?? 0;
            const mine = num(it.pointsOfStudent) ?? 0;
            const avg = num(it.classAveragePoints) ?? 0;
            const pct = (v: number) => (max ? Math.min(100, (v / max) * 100) : 0);
            return (
              <li key={it.orderNumber}>
                <div className={s.qHead}>
                  <span className={s.qText}>
                    {it.orderNumber}. {it.questionText}
                  </span>
                  <span className={`${s.qPts} tnum`}>
                    {it.pointsOfStudent}/{it.maxPoints}
                  </span>
                </div>
                <div
                  className={s.qBar}
                  role="img"
                  aria-label={`Tev ${it.pointsOfStudent} no ${it.maxPoints} punktiem, klasē vidēji ${it.classAveragePoints}`}
                >
                  <span className={s.qMine} style={{ width: `${pct(mine)}%` }} />
                  <span className={s.qAvg} style={{ left: `${pct(avg)}%` }} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <p className={s.footnote}>Josla rāda tavus punktus, svītra — klases vidējo.</p>
    </section>
  );
}
