import { useState } from "react";
import { Link } from "react-router-dom";
import { download } from "../../lib/api";
import { dayMonthShort, fmtNum, relativeDay, startOfDay } from "../../lib/format";
import { Button, Segmented } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { Page, Section } from "../../ui/Page";
import { Empty, ErrorState, Loading, errorMessage } from "../../ui/States";
import { Compare } from "./Compare";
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
import type { Journal } from "./types";
import s from "./Overview.module.css";

export default function Overview() {
  const period = useSelectedPeriod();
  const journals = useJournals();
  const ratings = useRatings(period.selected);
  const list = journals.data ?? [];
  const reports = useJournalReports(list, period.selected);
  const cmp = ratingsByDiscipline(ratings.data);

  const rows = list.map((j, i) => {
    const r = reports[i];
    const grades = gradesOf(r?.data);
    return { j, r, grades, avg: averages(grades) };
  });
  const loaded = rows.filter((x) => x.r?.isSuccess);
  const withGrades = rows.filter((x) => !x.r?.isSuccess || x.grades.length);
  const without = loaded.filter((x) => !x.grades.length);

  const subjectAvgs = loaded.map((x) => x.avg.numeric).filter((n): n is number => n != null);
  const overall = ratingTotals(ratings.data);
  const ownOverall = subjectAvgs.length ? subjectAvgs.reduce((a, b) => a + b, 0) / subjectAvgs.length : null;
  const allLoaded = rows.length > 0 && loaded.length === rows.length;

  let subtitle: React.ReactNode = null;
  if (overall) subtitle = <>Vidējā atzīme {fmtNum(overall.student, 2)}, klasē {fmtNum(overall.klass, 2)}</>;
  else if (allLoaded && ownOverall != null) subtitle = <>Vidējā atzīme {fmtNum(ownOverall, 2)}</>;

  return (
    <Page title="Atzīmes" subtitle={subtitle}>
      <div className={s.toolbar}>
        {period.options.length > 1 && period.selected && (
          <Segmented label="Periods" value={period.selected.key} onChange={period.select} options={period.options.map((o) => ({ value: o.key, label: o.label }))} />
        )}
        {period.selected && <DownloadReport p={period.selected} />}
      </div>

      <Recent />

      <Section title="Priekšmeti" aside={period.selected ? periodRange(period.selected) : undefined}>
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
            {allLoaded && !withGrades.length ? (
              <Empty title="Šajā periodā vēl nav atzīmju." hint="Izvēlies citu periodu augšā." />
            ) : (
              <ul className={s.subjects}>
                {withGrades.map(({ j, r, grades, avg }) => (
                  <SubjectRow
                    key={subjectSlug(j)}
                    j={j}
                    p={period.selected!}
                    grades={grades}
                    avg={avg}
                    pending={!!r?.isPending}
                    error={r?.isError ? r.error : null}
                    cmp={cmp.get(j.journalId.disciplineId)}
                  />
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
          </>
        )}
      </Section>
      <GradeSheet />
    </Page>
  );
}

const periodRange = (p: PeriodOption) => `${dayMonthShort(p.from)}–${dayMonthShort(p.to)}`;

function SubjectRow({
  j,
  p,
  grades,
  avg,
  pending,
  error,
  cmp,
}: {
  j: Journal;
  p: PeriodOption;
  grades: GradeEntry[];
  avg: ReturnType<typeof averages>;
  pending: boolean;
  error: unknown;
  cmp?: { numeric?: Comparison; percent?: Comparison };
}) {
  // Lead with the 1–10 scale; percent-only subjects lead with the percentage.
  const primary = avg.numeric != null ? "numeric" : avg.percent != null ? "percent" : null;
  const primaryValue = primary === "numeric" ? avg.numeric : primary === "percent" ? avg.percent : null;
  const c = primary ? cmp?.[primary] : undefined;

  return (
    <li className={s.subject}>
      <Link to={`/grades/${subjectSlug(j)}?p=${p.key}`} className={s.subjectLink}>
        <span className={s.name}>{j.name}</span>
        <span className={s.marks}>
          {pending ? (
            <span className={s.marksLoading} aria-label="Ielādē" />
          ) : error ? (
            <span className={s.rowError}>{errorMessage(error)}</span>
          ) : (
            grades.map((g) => <Grade key={g.id} value={g.value} test={g.isTest} size="sm" label={`${g.lessonType}, ${dayMonthShort(g.date)}`} />)
          )}
        </span>
        <span className={s.avg}>
          {primaryValue != null ? (
            <span className={s.avgValue}>
              <span className="visually-hidden">Vidējā </span>
              {fmtAvg(primaryValue, primary!)}
            </span>
          ) : null}
        </span>
        <span className={s.cmp}>{c && <Compare student={c.student} klass={c.klass} scale={primary!} />}</span>
      </Link>
    </li>
  );
}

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
    <Section title="Jaunākās atzīmes">
      <ul className={s.recent}>
        {items.map((e) => {
          const g = toEntry(e);
          return (
            <li key={e.id}>
              <button type="button" className={s.recentItem} onClick={() => open(e.id)}>
                <Grade value={g.value} test={g.isTest} size="md" />
                <span className={s.recentText}>
                  <span className={s.recentSubject}>{e.disciplineName}</span>
                  <span className={s.recentDate}>{recentDate(e.timeCreated)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function DownloadReport({ p }: { p: PeriodOption }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className={s.download}>
      <Button
        disabled={busy}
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
        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
        </svg>
        {busy ? "Gatavo izrakstu…" : "Lejupielādēt atzīmju izrakstu"}
      </Button>
      {err && (
        <p className={s.downloadErr} role="alert">
          Neizdevās lejupielādēt: {err}
        </p>
      )}
    </div>
  );
}
