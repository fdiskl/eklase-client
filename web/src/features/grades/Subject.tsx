import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { dayMonthShort, fmtNum, plural, weekdayShort } from "../../lib/format";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Card } from "../../ui/Card";
import { Chevron, Segmented, Tag } from "../../ui/Controls";
import { Grade, gradeColor } from "../../ui/Grade";
import { Empty, ErrorState, Loading } from "../../ui/States";
import { GradeChart } from "./Chart";
import { Arrow, deltaText, diffOf } from "./Compare";
import { averages, gradesOf, ratingsByDiscipline, useJournalReport, useJournals, useRatings, useSelectedPeriod, type Comparison, type Scale } from "./data";
import { fmtAvg } from "./format";
import { GradeSheet, useGradeParam } from "./GradeSheet";
import { plainText } from "./text";
import type { JournalChartData } from "./types";
import { WhatIf } from "./WhatIf";
import s from "./Subject.module.css";

export default function Subject() {
  useSubjectColors();
  const { id } = useParams();
  const period = useSelectedPeriod();
  const journals = useJournals();
  const journal = journals.data?.find((j) => String(j.journalId.disciplineId) === id);
  const report = useJournalReport(journal, period.selected);
  const ratings = useRatings(period.selected);
  const [, open] = useGradeParam();

  const back = (
    <Link to={`/grades${period.selected ? `?p=${period.selected.key}` : ""}`} className={s.back}>
      <Chevron dir="left" />
      Visi priekšmeti
    </Link>
  );

  const frame = (title: string, children: ReactNode, band?: ReactNode) => (
    <div className={s.page}>
      {band ?? (
        <header className={s.plainHead}>
          {back}
          <h1>{title}</h1>
        </header>
      )}
      {children}
      <GradeSheet />
    </div>
  );

  if (journals.isPending || period.isPending) return frame("Atzīmes", <Loading lines={8} />);
  if (journals.isError) return frame("Atzīmes", <ErrorState error={journals.error} retry={() => journals.refetch()} />);
  if (!journal)
    return frame(
      "Priekšmets nav atrasts",
      <Empty title="Šāda priekšmeta tavā žurnālu sarakstā nav." hint="Varbūt saite ir no cita mācību gada. Atgriezies pie visiem priekšmetiem." />,
    );

  const teachers = (journal.journalTeachers ?? []).map((t) => `${t.firstName} ${t.lastName}`).join(", ");
  const grades = gradesOf(report.data);
  const avg = averages(grades);
  const fromRatings = ratingsByDiscipline(ratings.data).get(journal.journalId.disciplineId);
  // Wait for ratings before falling back to the journal chart, so the class numbers don't jump.
  const charts = ratings.isPending ? null : report.data?.charts;
  const newestFirst = [...grades].reverse();
  const numericValues = grades.filter((g) => g.scale === "numeric" && g.n != null).map((g) => g.n!);

  const band = (
    <header className={s.band} style={subjectStyle(journal.name)}>
      {back}
      <h1 className={s.title}>{journal.name}</h1>
      {teachers && <p className={s.teacher}>{teachers}</p>}
      {report.isSuccess && (avg.numeric != null || avg.percent != null) && (
        <div className={s.stats}>
          {avg.numeric != null && (
            <Stat scale="numeric" value={avg.numeric} count={avg.numericCount} chart={charts?.decimalChartData} cmp={fromRatings?.numeric} pending={ratings.isPending} />
          )}
          {avg.percent != null && (
            <Stat scale="percent" value={avg.percent} count={avg.percentCount} chart={charts?.percentChartData} cmp={fromRatings?.percent} pending={ratings.isPending} />
          )}
        </div>
      )}
    </header>
  );

  return frame(
    journal.name,
    <>
      {period.options.length > 1 && period.selected && (
        <div className={s.toolbar}>
          <Segmented label="Periods" value={period.selected.key} onChange={period.select} options={period.options.map((o) => ({ value: o.key, label: o.label }))} />
        </div>
      )}

      {report.isPending ? (
        <Loading lines={8} />
      ) : report.isError ? (
        <ErrorState error={report.error} retry={() => report.refetch()} />
      ) : !grades.length ? (
        <Empty title="Šajā periodā šajā priekšmetā atzīmju nav." hint="Izvēlies citu periodu vai skaties dienasgrāmatā, kas notika stundās." />
      ) : (
        <div className={s.stack}>
          {avg.numeric == null && avg.percent == null && <p className={s.noAvg}>Vērtējumi bez skaitļa, tāpēc vidējās atzīmes nav.</p>}

          {(["numeric", "percent"] as const).map((sc) => {
            const gs = grades.filter((g) => g.scale === sc);
            if (!gs.length || !period.selected) return null;
            const own = sc === "numeric" ? avg.numeric : avg.percent;
            const chart = sc === "numeric" ? charts?.decimalChartData : charts?.percentChartData;
            const klass = fromRatings?.[sc]?.klass ?? chart?.averageClassEvaluation?.value ?? null;
            return (
              <Card key={sc} title={sc === "numeric" ? "Atzīmes laika gaitā" : "Procentu vērtējumi laika gaitā"}>
                <GradeChart grades={gs} scale={sc} from={period.selected.from} to={period.selected.to} studentAvg={own} classAvg={klass} onPick={open} />
              </Card>
            );
          })}

          {numericValues.length > 0 && <WhatIf key={`${id}-${period.selected?.key}`} values={numericValues} />}

          <Card
            flush
            title={
              <>
                Visi vērtējumi <span className={s.count}>{grades.length}</span>
              </>
            }
          >
            <ul className={s.list}>
              {newestFirst.map((g) => {
                const topic = plainText(g.topic);
                return (
                  <li key={g.id} className={s.item}>
                    <button type="button" className={s.itemBtn} onClick={() => open(g.id)}>
                      <span className={s.lead}>
                        <Grade value={g.value} test={g.isTest} label={g.lessonType} />
                      </span>
                      <span className={s.body}>
                        <span className={s.topic}>{topic || "Tēma nav ierakstīta"}</span>
                        <span className={s.meta}>
                          <span className="tnum">
                            {weekdayShort(g.date)}, {dayMonthShort(g.date)}
                          </span>
                          <Tag>{g.isTest ? "pārbaudes darbs" : g.lessonType.toLowerCase()}</Tag>
                        </span>
                      </span>
                      <Chevron />
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      )}
    </>,
    band,
  );
}

function Stat({ scale, value, count, chart, cmp, pending }: { scale: Scale; value: number; count: number; chart?: JournalChartData | null; cmp?: Comparison; pending: boolean }) {
  // Prefer /evaluation-ratings so the numbers match the overview; the journal report's chart is the fallback.
  const klass = cmp?.klass ?? chart?.averageClassEvaluation?.value ?? null;
  const classSize = cmp ? (cmp.classSize ?? 0) : (chart?.chartItems?.length ?? 0);
  const place = cmp ? (cmp.place ?? 0) : (chart?.studentPlace ?? 0);
  const shown = fmtAvg(value, scale);
  return (
    <div className={s.stat}>
      <div>
        <p className={s.statLabel}>{scale === "percent" ? "Vidēji procentos" : "Vidējā atzīme"}</p>
        <p className={[s.statValue, scale === "percent" && s.statValuePct].filter(Boolean).join(" ")} style={{ color: gradeColor(scale === "percent" ? `${value}%` : shown) }}>
          {shown}
        </p>
        <p className={s.statMeta}>no {plural(count, scale === "percent" ? "vērtējuma" : "atzīmes", scale === "percent" ? "vērtējumiem" : "atzīmēm")}</p>
      </div>
      {klass != null ? (
        <div className={s.statClass}>
          <p className={s.statLabel}>Klases vidējā</p>
          <p className={s.statClassValue}>{fmtAvg(klass, scale)}</p>
          <p className={s.delta}>
            <Arrow d={diffOf(value, klass, scale)} />
            {deltaText(value, klass, scale)}
          </p>
          {place > 0 && classSize > 0 && (
            <p className={s.statMeta}>
              {fmtNum(place, 0)}. vieta no {classSize}
            </p>
          )}
        </div>
      ) : pending ? (
        <div className={s.statClass} aria-hidden>
          <span className={s.statSkeleton} />
        </div>
      ) : null}
    </div>
  );
}
