import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { download } from "../../lib/api";
import { dayMonthShort, fmtNum, plural, relativeDay, startOfDay } from "../../lib/format";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { SubjectDot } from "../../ui/Card";
import { Segmented } from "../../ui/Controls";
import { Grade, gradeColor } from "../../ui/Grade";
import { Page } from "../../ui/Page";
import { Empty, ErrorState, Loading, errorMessage } from "../../ui/States";
import { Arrow, Compare, deltaText, diffOf } from "./Compare";
import {
  averages,
  gradesOf,
  ratingTotals,
  ratingsByDiscipline,
  subjectSlug,
  toEntry,
  useJournalReports,
  useJournals,
  useRatings,
  useSelectedPeriod,
  useSummary,
  type Comparison,
  type GradeEntry,
  type PeriodOption,
} from "./data";
import { fmtAvg } from "./format";
import { GradeSheet, useGradeParam } from "./GradeSheet";
import { overallTrend } from "./stats";
import { Sparkline, TrendChart } from "./Trend";
import type { Journal, JournalReport, RatingsEntry } from "./types";
import s from "./Overview.module.css";

type SortKey = "abc" | "avg" | "new";
const SORT_KEY = "ek.grades.sort";
function loadSort(): SortKey {
  try {
    const v = localStorage.getItem(SORT_KEY);
    return v === "avg" || v === "new" ? v : "abc";
  } catch {
    return "abc";
  }
}

interface RowData {
  j: Journal;
  pending: boolean;
  error: unknown;
  report?: JournalReport;
  grades: GradeEntry[];
  avg: ReturnType<typeof averages>;
}

export default function Overview() {
  useSubjectColors();
  const period = useSelectedPeriod();
  const journals = useJournals();
  const ratings = useRatings(period.selected);
  const list = journals.data ?? [];
  const reports = useJournalReports(list, period.selected);
  const cmp = ratingsByDiscipline(ratings.data);
  const [sort, setSortState] = useState<SortKey>(loadSort);
  const setSort = (k: SortKey) => {
    setSortState(k);
    try {
      localStorage.setItem(SORT_KEY, k);
    } catch {
      /* private mode: keep it for this visit only */
    }
  };

  const rows: RowData[] = list.map((j, i) => {
    const r = reports[i];
    const grades = gradesOf(r?.data);
    return { j, pending: !r || r.isPending, error: r?.isError ? r.error : null, report: r?.data, grades, avg: averages(grades) };
  });
  const loaded = rows.filter((x) => !x.pending && !x.error);
  const withGrades = sortRows(
    rows.filter((x) => x.pending || x.error || x.grades.length),
    sort,
  );
  const without = loaded.filter((x) => !x.grades.length);
  const allLoaded = rows.length > 0 && loaded.length === rows.length;

  return (
    <Page title="Atzīmes" actions={period.selected ? <DownloadReport p={period.selected} /> : undefined}>
      {period.options.length > 1 && period.selected && (
        <div className={s.toolbar}>
          <Segmented label="Periods" value={period.selected.key} onChange={period.select} options={period.options.map((o) => ({ value: o.key, label: o.label }))} />
          <span className={s.range}>{periodRange(period.selected)}</span>
        </div>
      )}

      {period.isError ? (
        <ErrorState error={period.error} retry={() => period.refetch()} />
      ) : journals.isPending || period.isPending ? (
        <Loading lines={8} />
      ) : journals.isError ? (
        <ErrorState error={journals.error} retry={() => journals.refetch()} />
      ) : !list.length ? (
        <Empty title="Nav neviena priekšmeta žurnāla." hint="Kad skola pievienos tevi priekšmetu žurnāliem, atzīmes parādīsies šeit." />
      ) : (
        <>
          <Hero rows={rows} allLoaded={allLoaded} ratings={ratings.data} ratingsPending={ratings.isPending} p={period.selected!} />
          <Recent />
          <section className={s.section} aria-labelledby="subjects-h">
            <div className={s.sectionHead}>
              <h2 id="subjects-h">Priekšmeti</h2>
              {withGrades.length > 1 && (
                <Segmented
                  label="Kārtot priekšmetus"
                  value={sort}
                  onChange={setSort}
                  options={[
                    { value: "abc", label: "A–Z" },
                    { value: "avg", label: "Vidējā" },
                    { value: "new", label: "Jaunākās" },
                  ]}
                />
              )}
            </div>
            {allLoaded && !withGrades.length ? (
              <Empty title="Šajā periodā vēl nav atzīmju." hint="Izvēlies citu periodu augšā." />
            ) : (
              <ul className={s.grid}>
                {withGrades.map((x) => (
                  <SubjectCard key={subjectSlug(x.j)} row={x} p={period.selected!} cmp={cmp.get(x.j.journalId.disciplineId)} />
                ))}
              </ul>
            )}
            {without.length > 0 && (
              <p className={s.without}>
                Bez atzīmēm šajā periodā:{" "}
                {without.map((x, i) => (
                  <span key={subjectSlug(x.j)}>
                    {i > 0 && ", "}
                    <Link to={`/grades/${subjectSlug(x.j)}?p=${period.selected!.key}`}>{x.j.name}</Link>
                  </span>
                ))}
                .
              </p>
            )}
          </section>
        </>
      )}
      <GradeSheet />
    </Page>
  );
}

const periodRange = (p: PeriodOption) => `${dayMonthShort(p.from)}–${dayMonthShort(p.to)}`;

/** Lead with the 1–10 scale; percent-only subjects lead with the percentage. */
function primaryOf(avg: RowData["avg"]) {
  if (avg.numeric != null) return { scale: "numeric" as const, value: avg.numeric };
  if (avg.percent != null) return { scale: "percent" as const, value: avg.percent };
  return null;
}

function sortRows(rows: RowData[], key: SortKey) {
  const byName = (a: RowData, b: RowData) => a.j.name.localeCompare(b.j.name, "lv");
  const avgOf = (r: RowData) => {
    const p = primaryOf(r.avg);
    return p ? (p.scale === "percent" ? p.value / 10 : p.value) : -1;
  };
  const lastOf = (r: RowData) => r.grades[r.grades.length - 1]?.date ?? "";
  return [...rows].sort((a, b) => {
    if (key === "avg") return avgOf(b) - avgOf(a) || byName(a, b);
    if (key === "new") return lastOf(b).localeCompare(lastOf(a)) || byName(a, b);
    return byName(a, b);
  });
}

function percentTotal(ratings: RatingsEntry[] | null | undefined): Comparison | null {
  const c = ratings?.find((r) => r.type === "Percent")?.charts.averageEvaluationsByDisciplineChart;
  if (!c?.averageStudentEvaluationTotal || !c.averageClassEvaluationTotal) return null;
  return { student: c.averageStudentEvaluationTotal.value, klass: c.averageClassEvaluationTotal.value };
}

// ---------------------------------------------------------------- hero

function Hero({ rows, allLoaded, ratings, ratingsPending, p }: { rows: RowData[]; allLoaded: boolean; ratings: RatingsEntry[] | null | undefined; ratingsPending: boolean; p: PeriodOption }) {
  const subjectAvgs = rows.map((x) => x.avg.numeric).filter((n): n is number => n != null);
  const own = subjectAvgs.length ? subjectAvgs.reduce((a, b) => a + b, 0) / subjectAvgs.length : null;
  const totals = ratingTotals(ratings);
  const pct = percentTotal(ratings);
  // E-klase's own total (mean of subject averages) when available; ours otherwise, once every subject is in.
  const value = totals?.student ?? (allLoaded && !ratingsPending ? own : null);
  const trend = allLoaded ? overallTrend(rows.map((x) => x.grades)) : [];

  if (value == null && (!allLoaded || ratingsPending))
    return (
      <div className={s.hero} aria-busy>
        <Loading lines={3} />
      </div>
    );
  if (value == null) return null;

  const shown = fmtNum(value, 2);
  return (
    <section className={s.hero} aria-label="Kopējā vidējā atzīme">
      <div className={s.heroTop}>
        <div className={s.heroMain}>
          <p className={s.heroLabel}>Vidējā atzīme</p>
          <p className={s.heroValue} style={{ color: gradeColor(shown) }}>
            {shown}
          </p>
          {allLoaded && <p className={s.heroMeta}>no {plural(subjectAvgs.length, "priekšmeta", "priekšmetiem")}</p>}
        </div>
        {totals && (
          <div className={s.heroClass}>
            <p className={s.heroLabel}>Klases vidējā</p>
            <p className={s.heroClassValue}>{fmtNum(totals.klass, 2)}</p>
            <p className={s.delta}>
              <Arrow d={diffOf(totals.student, totals.klass, "numeric")} />
              {deltaText(totals.student, totals.klass, "numeric")}
            </p>
          </div>
        )}
      </div>
      {trend.length > 1 && (
        <div className={s.heroChart}>
          <TrendChart points={trend} from={p.from} to={p.to} />
        </div>
      )}
      {pct && (
        <p className={s.heroPct}>
          Procentu vērtējumi: tev <b className="tnum">{fmtAvg(pct.student, "percent")}</b>, klasē <span className="tnum">{fmtAvg(pct.klass, "percent")}</span>
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- subjects

function SubjectCard({ row, p, cmp }: { row: RowData; p: PeriodOption; cmp?: { numeric?: Comparison; percent?: Comparison } }) {
  const { j, grades, avg, pending, error, report } = row;
  const primary = primaryOf(avg);
  const scale = primary?.scale;
  // Class average: /evaluation-ratings first (matches the hero), the journal report's chart otherwise.
  const chart = scale === "numeric" ? report?.charts?.decimalChartData : scale === "percent" ? report?.charts?.percentChartData : null;
  const klass = scale ? (cmp?.[scale]?.klass ?? chart?.averageClassEvaluation?.value ?? null) : null;
  const series = scale ? grades.filter((g) => g.scale === scale && g.n != null).map((g) => g.n!) : [];
  const last5 = grades.slice(-5);
  const lastDate = grades[grades.length - 1]?.date;
  const shown = primary ? fmtAvg(primary.value, primary.scale) : null;

  let body: ReactNode;
  if (pending) body = <span className={s.skeleton} aria-label="Ielādē" />;
  else if (error) body = <span className={s.cardError}>{errorMessage(error)}</span>;
  else
    body = (
      <>
        <Sparkline values={series} min={scale === "percent" ? 0 : 1} max={scale === "percent" ? 100 : 10} />
        <span className={s.cardFoot}>
          <span className={s.pills} aria-hidden>
            {last5.map((g) => (
              <Grade key={g.id} value={g.value} test={g.isTest} size="sm" />
            ))}
          </span>
          {klass != null && primary && <Compare student={primary.value} klass={klass} scale={primary.scale} />}
        </span>
      </>
    );

  return (
    <li>
      <Link to={`/grades/${subjectSlug(j)}?p=${p.key}`} className={s.card} style={subjectStyle(j.name)}>
        <span className={s.cardHead}>
          <span className={s.cardTitle}>
            <span className={s.cardName}>{j.name}</span>
            {!pending && !error && (
              <span className={s.cardMeta}>
                {plural(grades.length, "vērtējums", "vērtējumi")}
                {lastDate && <>, pēdējais {dayMonthShort(lastDate)}</>}
              </span>
            )}
          </span>
          {shown && (
            <span className={s.cardAvg} style={{ color: gradeColor(shown) }}>
              <span className="visually-hidden">Vidējā </span>
              {shown}
            </span>
          )}
        </span>
        {body}
        {avg.numeric != null && avg.percent != null && <span className={s.cardPct}>Procentos {fmtAvg(avg.percent, "percent")}</span>}
        {!pending && !error && (
          <span className="visually-hidden">
            Pēdējie vērtējumi: {last5.map((g) => `${g.value}${g.isTest ? " (pārbaudes darbs)" : ""}`).join(", ")}.
          </span>
        )}
      </Link>
    </li>
  );
}

// ---------------------------------------------------------------- recent

/** "šodien" / "vakar" / "26. nov." */
function recentDate(iso: string) {
  const days = Math.round((startOfDay(new Date()).getTime() - startOfDay(new Date(iso)).getTime()) / 86_400_000);
  return days <= 1 ? relativeDay(iso) : dayMonthShort(iso);
}

function Recent() {
  const q = useSummary();
  const [, open] = useGradeParam();
  const items = (q.data?.evaluations ?? []).filter((e) => !e.isNonAttendance).slice(0, 12);
  if (q.isPending) return <Loading lines={2} />;
  if (q.isError || !items.length) return null;
  return (
    <section className={s.section} aria-labelledby="recent-h">
      <div className={s.sectionHead}>
        <h2 id="recent-h">Jaunākās atzīmes</h2>
      </div>
      <ul className={s.recent}>
        {items.map((e) => {
          const g = toEntry(e);
          const subject = e.disciplineName ?? "";
          return (
            <li key={e.id}>
              <button type="button" className={s.recentItem} onClick={() => open(e.id)}>
                <span className={s.recentTop}>
                  <Grade value={g.value} test={g.isTest} label={`${subject}, ${g.lessonType}`} />
                  <span className={s.recentDate}>{recentDate(e.timeCreated)}</span>
                </span>
                <span className={s.recentSubject}>
                  <SubjectDot name={subject} size={8} />
                  <span>{subject}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- PDF

function DownloadReport({ p }: { p: PeriodOption }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const label = busy ? "Gatavo atzīmju izrakstu…" : `Lejupielādēt atzīmju izrakstu (PDF), ${periodRange(p)}`;
  return (
    <div className={s.download}>
      <button
        type="button"
        className={s.iconBtn}
        disabled={busy}
        aria-label={label}
        title={label}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          try {
            await download("/evaluation-reports", { from: p.from, to: p.to }, `atzimes-${p.from}-${p.to}.pdf`);
          } catch (e) {
            setErr(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
        </svg>
        <span className={s.iconText}>{busy ? "Gatavo…" : "PDF"}</span>
      </button>
      {err && (
        <p className={s.downloadErr} role="alert">
          Neizdevās lejupielādēt: {err}
        </p>
      )}
    </div>
  );
}
