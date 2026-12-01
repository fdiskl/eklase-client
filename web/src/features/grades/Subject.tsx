import { Link, useParams } from "react-router-dom";
import { dayMonthShort, fmtNum, plural, weekdayShort } from "../../lib/format";
import { plainText } from "./text";
import { Chevron, Segmented, Tag } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { Page, Section } from "../../ui/Page";
import { Empty, ErrorState, Loading } from "../../ui/States";
import { GradeChart } from "./Chart";
import { Compare } from "./Compare";
import { averages, gradesOf, ratingsByDiscipline, useJournalReport, useJournals, useRatings, useSelectedPeriod, type Comparison, type Scale } from "./data";
import { fmtAvg } from "./format";
import { GradeSheet, useGradeParam } from "./GradeSheet";
import type { JournalChartData } from "./types";
import s from "./Subject.module.css";

export default function Subject() {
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

  if (journals.isPending || period.isPending)
    return (
      <Page title="Atzīmes">
        <Loading lines={8} />
      </Page>
    );
  if (journals.isError)
    return (
      <Page title="Atzīmes">
        <ErrorState error={journals.error} retry={() => journals.refetch()} />
      </Page>
    );
  if (!journal)
    return (
      <Page title="Priekšmets nav atrasts">
        {back}
        <Empty title="Šāda priekšmeta tavā žurnālu sarakstā nav." hint="Varbūt saite ir no cita mācību gada. Atgriezies pie visiem priekšmetiem." />
      </Page>
    );

  const teachers = (journal.journalTeachers ?? []).map((t) => `${t.firstName} ${t.lastName}`).join(", ");
  const grades = gradesOf(report.data);
  const avg = averages(grades);
  const fromRatings = ratingsByDiscipline(ratings.data).get(journal.journalId.disciplineId);
  // Wait for ratings before falling back to the journal chart, so the class numbers don't jump.
  const charts = ratings.isPending ? null : report.data?.charts;
  const newestFirst = [...grades].reverse();

  return (
    <Page title={journal.name} subtitle={teachers || undefined}>
      {back}
      <div className={s.toolbar}>
        {period.options.length > 1 && period.selected && (
          <Segmented label="Periods" value={period.selected.key} onChange={period.select} options={period.options.map((o) => ({ value: o.key, label: o.label }))} />
        )}
      </div>

      {report.isPending ? (
        <Loading lines={8} />
      ) : report.isError ? (
        <ErrorState error={report.error} retry={() => report.refetch()} />
      ) : !grades.length ? (
        <Empty title="Šajā periodā šajā priekšmetā atzīmju nav." hint="Izvēlies citu periodu vai skaties dienasgrāmatā, kas notika stundās." />
      ) : (
        <>
          <div className={s.stats}>
            {avg.numeric != null && (
              <Stat scale="numeric" value={avg.numeric} count={avg.numericCount} chart={charts?.decimalChartData} cmp={fromRatings?.numeric} />
            )}
            {avg.percent != null && (
              <Stat scale="percent" value={avg.percent} count={avg.percentCount} chart={charts?.percentChartData} cmp={fromRatings?.percent} />
            )}
            {avg.numeric == null && avg.percent == null && <p className={s.noAvg}>Vērtējumi bez skaitļa, tāpēc vidējās atzīmes nav.</p>}
          </div>

          {(["numeric", "percent"] as const).map((sc) => {
            const gs = grades.filter((g) => g.scale === sc);
            if (!gs.length || !period.selected) return null;
            const own = sc === "numeric" ? avg.numeric : avg.percent;
            const chart = sc === "numeric" ? charts?.decimalChartData : charts?.percentChartData;
            const klass = fromRatings?.[sc]?.klass ?? chart?.averageClassEvaluation?.value ?? null;
            return (
              <Section key={sc} title={sc === "numeric" ? "Atzīmes laika gaitā" : "Procentu vērtējumi laika gaitā"}>
                <GradeChart grades={gs} scale={sc} from={period.selected.from} to={period.selected.to} studentAvg={own} classAvg={klass} onPick={open} />
              </Section>
            );
          })}

          <Section title="Visi vērtējumi" aside={plural(grades.length, "vērtējums", "vērtējumi")}>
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
                          <Tag>{g.lessonType}</Tag>
                        </span>
                      </span>
                      <Chevron />
                    </button>
                  </li>
                );
              })}
            </ul>
          </Section>
        </>
      )}
      <GradeSheet />
    </Page>
  );
}

function Stat({ scale, value, count, chart, cmp }: { scale: Scale; value: number; count: number; chart?: JournalChartData | null; cmp?: Comparison }) {
  // Prefer /evaluation-ratings so the numbers match the overview; the journal report's chart is the fallback.
  const klass = cmp?.klass ?? chart?.averageClassEvaluation?.value ?? null;
  const classSize = cmp ? (cmp.classSize ?? 0) : (chart?.chartItems?.length ?? 0);
  const place = cmp ? (cmp.place ?? 0) : (chart?.studentPlace ?? 0);
  return (
    <div className={s.stat}>
      <p className={s.statLabel}>{scale === "percent" ? "Vidēji procentos" : "Vidējā atzīme"}</p>
      <p className={s.statValue}>{fmtAvg(value, scale)}</p>
      <p className={s.statMeta}>no {plural(count, scale === "percent" ? "vērtējuma" : "atzīmes", scale === "percent" ? "vērtējumiem" : "atzīmēm")}</p>
      {klass != null && (
        <div className={s.statCompare}>
          <Compare student={value} klass={klass} scale={scale} wide hideText />
          <p className={s.statMeta}>
            Klases vidējā {fmtAvg(klass, scale)}
            {place > 0 && classSize > 0 && <>, tu esi {fmtNum(place, 0)}. vietā no {classSize}</>}
          </p>
        </div>
      )}
    </div>
  );
}
