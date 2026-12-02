import { useState } from "react";
import { dayMonthShort, fmtNum, fullDate, num, time } from "../../lib/format";
import { plainText } from "./text";
import { Chevron, Tag } from "../../ui/Controls";
import { Grade, gradeColor } from "../../ui/Grade";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Rich } from "../../ui/Rich";
import { Modal } from "../../ui/Modal";
import { ErrorState, Loading } from "../../ui/States";
import { useEvaluation, useTestReport } from "./data";
import { fmtAvg } from "./format";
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

/** One grade in a modal. Mount it after any modal it may open on top of. */
export function GradeSheet() {
  useSubjectColors();
  const [id, setId] = useGradeParam();
  // Keep the last grade on screen while the dialog fades out.
  const [shown, setShown] = useState(id);
  if (id != null && id !== shown) setShown(id);
  const q = useEvaluation(shown);
  const title = q.data?.lesson.disciplineName ?? "Atzīme";
  return (
    <Modal open={id != null} onClose={() => setId(null)} title={title}>
      {q.isPending ? <Loading lines={6} /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : <Detail d={q.data} />}
    </Modal>
  );
}

function Detail({ d }: { d: EvaluationDetail }) {
  const { evaluation: e, lesson } = d;
  const isTest = lesson.type.lessonTypeId === "ltid_Test" || !!lesson.testId;
  const weight = num(e.evaluationWeight);
  const notes = [e.testNotes, e.achievementRecordText].map((t) => (t ? plainText(t) : "")).filter(Boolean);
  const edits = (d.editedEvaluations ?? []).filter((x) => x.value);

  return (
    <div className={s.detail}>
      <div className={s.hero} style={subjectStyle(lesson.disciplineName)}>
        <Grade value={e.value} test={isTest} size="lg" label={lesson.type.name} />
        <div className={s.heroText}>
          <p className={s.type}>{lesson.type.name}</p>
          <p className={s.meta}>{fullDate(lesson.lessonDate)}</p>
          {weight != null && weight > 0 && <p className={s.meta}>Svars {fmtNum(weight, weight % 1 ? 1 : 0)}%</p>}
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

      {d.statistics?.chartItems?.length ? <Distribution stats={d.statistics} value={e.value} /> : null}

      {lesson.testId ? <TestBreakdown testId={lesson.testId} /> : null}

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
    </div>
  );
}

/** Class distribution of this grade: one column per grade value in its grade colour; yours is solid and marked "tu". */
function Distribution({ stats, value }: { stats: NonNullable<EvaluationDetail["statistics"]>; value: string }) {
  const items = stats.chartItems ?? [];
  const avg = num(stats.averageClassEvaluation);
  const percent = scaleOf(value) === "percent";
  const mine = num(value);
  const avgAt = avg == null ? 0 : Math.min(100, Math.max(0, percent ? avg : (avg - 0.5) * 10));
  // Numeric grades: one column per value 1–10. Percent: ten 10%-wide bins.
  const bins = percent
    ? Array.from({ length: 10 }, (_, i) => ({ label: `${i * 10}`, color: gradeColor(`${i * 10 + 5}%`), test: (v: number) => (i === 9 ? v >= 90 : v >= i * 10 && v < i * 10 + 10) }))
    : Array.from({ length: 10 }, (_, i) => ({ label: String(i + 1), color: gradeColor(String(i + 1)), test: (v: number) => Math.round(v) === i + 1 }));
  const counts = bins.map((b) => items.filter(b.test).length);
  const peak = Math.max(1, ...counts);
  const mineBin = mine == null ? -1 : bins.findIndex((b) => b.test(mine));
  const summary = `Klasē ${items.length} vērtējumi${mineBin >= 0 ? `, tavējais ${value}` : ""}. ${bins
    .map((b, i) => (counts[i] ? `${b.label}${percent ? "%" : ""}: ${counts[i]}` : ""))
    .filter(Boolean)
    .join("; ")}.`;

  return (
    <section className={s.block}>
      <h3>Klasē</h3>
      <p className={s.statLine}>
        {avg != null && (
          <>
            Vidējā <b className="tnum">{fmtAvg(avg, percent ? "percent" : "numeric")}</b>
          </>
        )}
        {stats.studentPlace > 0 && (
          <>
            {avg != null && ", "}
            tu esi <b className="tnum">{stats.studentPlace}.</b> vietā no {items.length}
          </>
        )}
      </p>
      <div className={s.hist} role="img" aria-label={summary}>
        {avg != null && (
          <span className={s.avgLine} aria-hidden style={{ left: `${avgAt}%` }}>
            <span style={{ transform: `translateX(-${avgAt}%)` }}>vidējā {fmtAvg(avg, percent ? "percent" : "numeric")}</span>
          </span>
        )}
        {bins.map((b, i) => (
          <div key={b.label} className={[s.col, i === mineBin && s.colMine].filter(Boolean).join(" ")} aria-hidden style={{ color: b.color }}>
            <span className={s.count}>{counts[i] || ""}</span>
            <span className={s.bar} style={{ height: `${(counts[i] / peak) * 100}%` }} />
            <span className={s.binLabel}>{b.label}</span>
            <span className={s.you}>{i === mineBin ? "tu" : ""}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function TestBreakdown({ testId }: { testId: number }) {
  const q = useTestReport(testId);
  if (q.isPending) return <Loading lines={3} />;
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return null;
  return <TestTable r={q.data} />;
}

function TestTable({ r }: { r: TestReport }) {
  const qs = [...(r.testQuestionReportItems ?? [])].sort((a, b) => a.orderNumber - b.orderNumber);
  const t = r.totals;
  const scale = (r.evaluationScaleItems ?? []).filter((x) => x.evaluationValue);
  return (
    <section className={s.block}>
      <h3>Pārbaudes darbs pa uzdevumiem</h3>
      {t && (
        <p className={s.statLine}>
          Tu ieguvi <b className="tnum">{t.pointsOfStudent}</b> no {t.maxTestPoints} punktiem ({r.studentPointPercentage}), klasē vidēji{" "}
          <span className="tnum">
            {t.averageClassPoints} ({r.averageClassPointPercentage})
          </span>
          .
        </p>
      )}
      {qs.length > 0 && (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <caption className="visually-hidden">Punkti katrā uzdevumā salīdzinājumā ar maksimālo un klases vidējo</caption>
            <thead>
              <tr>
                <th scope="col" className={s.nr}>
                  Nr.
                </th>
                <th scope="col">Uzdevums</th>
                <th scope="col" className={s.numCol}>
                  Tavi punkti
                </th>
                <th scope="col" className={s.numCol}>
                  Klasē
                </th>
              </tr>
            </thead>
            <tbody>
              {qs.map((x) => {
                const max = num(x.maxPoints) ?? 0;
                const mine = num(x.pointsOfStudent) ?? 0;
                const cls = num(x.classAveragePoints) ?? 0;
                const w = (v: number) => `${max ? Math.min(100, (v / max) * 100) : 0}%`;
                return (
                  <tr key={x.orderNumber}>
                    <td className={s.nr}>{x.orderNumber}</td>
                    <td className={s.q}>{x.questionText}</td>
                    <td className={s.numCol}>
                      <span className={s.pts}>
                        <b>{x.pointsOfStudent}</b>
                        <span className={s.of}> / {x.maxPoints}</span>
                      </span>
                      <span className={s.mini} aria-hidden>
                        <span className={s.miniBar} style={{ width: w(mine) }} />
                        <span className={s.miniTick} style={{ left: w(cls) }} />
                      </span>
                    </td>
                    <td className={`${s.numCol} ${s.cls}`}>{x.classAveragePoints}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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
    </section>
  );
}
