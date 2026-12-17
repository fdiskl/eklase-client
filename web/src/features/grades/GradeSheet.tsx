import { fmtWeight, parseWeight } from "../../lib/weights";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useGradesSeen } from "../../lib/local";
import { intent } from "../../lib/intent";
import { dayMonthShort, fmtNum, fullDate, num, time } from "../../lib/format";
import { plainText } from "./text";
import { Chevron, Tag } from "../../ui/Controls";
import { Grade, WeightBadge } from "../../ui/Grade";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Rich } from "../../ui/Rich";
import { Modal } from "../../ui/Modal";
import { ErrorState, Loading } from "../../ui/States";
import { prefetchGrade, useEvaluation, useTestReport } from "./data";
import { gradeClass } from "./shared";
import { ClassChart } from "./ClassChart";
import { fmtAvg } from "./format";
import { TestQuestions, TestResults } from "./TestReportView";
import { useModalParam } from "./params";
import { scaleOf } from "./stats";
import type { EvaluationDetail, TestReport } from "./types";
import s from "./GradeSheet.module.css";

/** The open grade lives in `?g=<evaluationId>` on any route, so it survives reloads, can be shared, and Back closes it. */
export function useGradeParam() {
  const { value, open, close } = useModalParam("g");
  const set = (v: number | null) => (v == null ? close() : open(String(v)));
  return [value && /^\d+$/.test(value) ? Number(value) : null, set] as const;
}

/** Props for a control that opens a grade: its sheet's data starts loading on hover, focus or touch. */
export function useGradePreload() {
  const qc = useQueryClient();
  return (id: number) => intent(() => void prefetchGrade(qc, id).catch(() => {}));
}

/** One grade in a modal. Mount it after any modal it may open on top of. */
export function GradeSheet() {
  useSubjectColors();
  const [id, setId] = useGradeParam();
  // Keep the last grade on screen while the dialog fades out.
  const [shown, setShown] = useState(id);
  if (id != null && id !== shown) setShown(id);
  const q = useEvaluation(shown);
  const { markSeen } = useGradesSeen();
  // Opening a grade marks it as seen, so it stops showing as "jauna".
  useEffect(() => {
    if (id != null) markSeen(id);
  }, [id]);
  const title = q.data?.lesson.disciplineName ?? "Atzīme";
  return (
    <Modal open={id != null} onClose={() => setId(null)} title={title} size={q.data?.statistics?.chartItems?.length || q.data?.lesson.testId ? "lg" : "md"}>
      {q.isPending ? <Loading lines={6} /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : <Detail d={q.data} />}
    </Modal>
  );
}

function Detail({ d }: { d: EvaluationDetail }) {
  const { evaluation: e, lesson } = d;
  const isTest = lesson.type.lessonTypeId === "ltid_Test" || !!lesson.testId;
  const weight = parseWeight(e.evaluationWeight);
  const notes = [e.testNotes, e.achievementRecordText].map((t) => (t ? plainText(t) : "")).filter(Boolean);
  const edits = (d.editedEvaluations ?? []).filter((x) => x.value);
  const report = useTestReport(lesson.testId ?? null);
  const klass = gradeClass(d, report.data);
  const r = klass.report;
  const stats = klass.stats;
  const scale = (r?.evaluationScaleItems ?? []).filter((x) => x.evaluationValue);

  const about = (
    <>
      {(lesson.lessonSubject?.text || lesson.lessonSubject?.attachments?.length) && (
        <section className={s.block}>
          <h3>Stundas tēma</h3>
          <Rich html={lesson.lessonSubject.text} attachments={lesson.lessonSubject.attachments} className={s.topic} />
        </section>
      )}
      <section className={s.block}>
        <h3>Ieraksts</h3>
        <dl className={s.facts}>
          <dt>Ielika</dt>
          <dd>{e.authorName}</dd>
          <dt>Ierakstīts</dt>
          <dd>
            {dayMonthShort(e.timeCreated)}, {time(e.timeCreated)}
          </dd>
          {lesson.lessonNumberInDiary ? (
            <>
              <dt>Stunda</dt>
              <dd>{lesson.lessonNumberInDiary}. stunda</dd>
            </>
          ) : null}
          {weight != null && (
            <>
              <dt>Svars</dt>
              <dd>{fmtWeight(weight)} no gala vērtējuma</dd>
            </>
          )}
          {edits.length > 0 && (
            <>
              <dt>Labots</dt>
              <dd>
                iepriekš{" "}
                {edits.map((x, i) => (
                  <span key={i}>
                    {i > 0 && ", "}
                    <b>{x.value}</b>
                  </span>
                ))}
              </dd>
            </>
          )}
        </dl>
      </section>
    </>
  );

  return (
    <div className={s.detail}>
      <div className={s.hero} style={subjectStyle(lesson.disciplineName)}>
        <Grade value={e.value} test={isTest} size="lg" label={lesson.type.name} />
        <div className={s.heroText}>
          <p className={s.type}>{lesson.type.name}</p>
          <p className={s.meta}>{fullDate(lesson.lessonDate)}</p>
          {weight != null && (
            <p className={`${s.meta} mt-1 flex items-center gap-1.5`}>
              <WeightBadge weight={weight} />
              no gala vērtējuma
            </p>
          )}
        </div>
      </div>

      {notes.length > 0 && (
        <section className={s.block}>
          <h3>Skolotāja komentārs</h3>
          {notes.map((n, i) => (
            <p key={i} className={s.note}>
              {n}
            </p>
          ))}
        </section>
      )}

      {r && (
        <section className={s.block} style={subjectStyle(lesson.disciplineName)}>
          <h3>Rezultāts</h3>
          <TestResults r={r} />
        </section>
      )}

      {stats ? (
        // Wide sheet: the class chart beside the lesson facts.
        <div className={s.split}>
          <Distribution stats={stats} value={e.value} report={r} />
          <div>{about}</div>
        </div>
      ) : (
        about
      )}

      {lesson.testId && report.isPending && <Loading lines={3} />}
      {report.isError && <ErrorState error={report.error} retry={() => report.refetch()} />}
      {!!r?.testQuestionReportItems?.length && (
        <section className={s.block}>
          <h3>Uzdevumi</h3>
          <TestQuestions r={r} />
        </section>
      )}

      {scale.length > 0 && (
        <details className={s.scale}>
          <summary>
            <Chevron />
            Vērtēšanas skala
          </summary>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">Atzīme</th>
                <th scope="col" className={s.numCol}>
                  No punktiem
                </th>
                <th scope="col" className={s.numCol}>
                  No %
                </th>
              </tr>
            </thead>
            <tbody>
              {scale.map((x) => (
                <tr key={x.evaluationValue} className={x.isCurrentUserEvaluation ? s.mineRow : undefined}>
                  <td>
                    {x.evaluationValue}
                    {x.isCurrentUserEvaluation && <Tag>tava</Tag>}
                  </td>
                  <td className={s.numCol}>{x.points}</td>
                  <td className={s.numCol}>{x.percent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}

/** How the class did: every student's result, yours marked. */
function Distribution({ stats, value, report }: { stats: NonNullable<EvaluationDetail["statistics"]>; value: string; report?: TestReport | null }) {
  const items = stats.chartItems ?? [];
  const avg = num(stats.averageClassEvaluation);
  const percent = scaleOf(value) === "percent";

  return (
    <section className={s.block}>
      <h3>Klasē</h3>
      <p className={s.statLine}>
        {/* With a test report the averages are in the cards above. */}
        {avg != null && !report && (
          <>
            Vidējā <b className="tnum">{fmtAvg(avg, percent ? "percent" : "numeric")}</b>
            {stats.studentPlace > 0 && " · "}
          </>
        )}
        {stats.studentPlace > 0 && (
          <>
            <b className="tnum">{stats.studentPlace}.</b> vieta no {items.length}
          </>
        )}
      </p>
      <ClassChart grades={items} mineIndex={stats.indexOfStudentEvaluation} average={avg} percent={percent} report={report} />
    </section>
  );
}
