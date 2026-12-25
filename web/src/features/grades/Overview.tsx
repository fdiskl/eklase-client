import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Ellipsis, Scale } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useMedia } from "@/lib/useMedia";
import { download, ek, getProfile } from "../../lib/api";
import type { ProfilesByYear } from "../profile/types";
import { addDays, dayMonthShort, isoDate, plural } from "../../lib/format";
import { keyFor } from "../../lib/account";
import { useGradesSeen } from "../../lib/local";
import { useWeights } from "../../lib/weights";
import { useSubjectColors } from "../../lib/subjects";
import { SubjectDot } from "../../ui/Card";
import { Mark, Segmented } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { Page } from "../../ui/Page";
import { Empty, ErrorState, Loading, errorMessage } from "../../ui/States";
import { ClassView, ScaleSwitch } from "./ClassView";
import {
  compareOn,
  gradesOf,
  ratingTotals,
  ratingsByDiscipline,
  subjectSlug,
  useJournalReports,
  useJournals,
  useRatings,
  useSelectedPeriod,
  useSummary,
  type GradeEntry,
  type PeriodOption,
  type SubjectComparison,
} from "./data";
import { Delta, Figure } from "./Delta";
import { fmtAvg } from "./format";
import { goalNote, useGoal } from "./goals";
import { GradeSheet, useGradeParam, useGradePreload } from "./GradeSheet";
import { useShowPlainAvg } from "./prefs";
import { LineChart } from "./LineChart";
import { useViewParam } from "./params";
import { SharedHelpButton } from "./SharedHelp";
import { averages, mean, plainItems, sortValue, valuesOn, trend, weightedItems, weightedMean, type Averages, type Item, type Scored, type TrendPoint } from "./stats";
import { GradeList, SubjectModal, useSubjectParam } from "./SubjectModal";
import type { Journal, JournalReport, RatingsEntry } from "./types";

/** avg = highest average first, low = lowest first. */
type SortKey = "abc" | "avg" | "low" | "new";
const SORT_KEY = "ek.grades.sort";
function loadSort(): SortKey {
  try {
    const v = localStorage.getItem(keyFor(SORT_KEY));
    return v === "avg" || v === "low" || v === "new" ? v : "abc";
  } catch {
    return "abc";
  }
}

export interface RowData {
  j: Journal;
  pending: boolean;
  error: unknown;
  retry: () => void;
  report?: JournalReport;
  grades: GradeEntry[];
  avg: Averages;
  /** The weighted 1–10 average ("Svērtā"), when the subject has weighted grades and all their weights are known. */
  weighted: number | null;
  /** The grades behind the subject's main 1–10 average; null when there are none (or their weights aren't known yet). */
  items: Item[] | null;
}

/**
 * Phones show one average column (the scale picked in the list's header); wider screens show both. The last grades get
 * their own column only where the name still has room: the list's own width in rem, so a bigger text size counts too.
 */
const ROW = "grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 md:grid-cols-[minmax(0,1fr)_6rem_6rem] md:gap-x-5 md:@min-[45rem]:grid-cols-[minmax(0,1fr)_18.5rem_4.75rem_4.75rem] md:@min-[45rem]:gap-x-4 md:@min-[60rem]:grid-cols-[minmax(0,1fr)_minmax(19rem,1fr)_6rem_6rem] md:@min-[60rem]:gap-x-6";

export default function Overview() {
  useSubjectColors();
  const period = useSelectedPeriod();
  const journals = useJournals();
  const ratings = useRatings(period.selected);
  const list = journals.data ?? [];
  const reports = useJournalReports(list, period.selected);
  const cmp = ratingsByDiscipline(ratings.data);
  const subject = useSubjectParam();
  const [, openGrade] = useGradeParam();
  const fresh = useUnseenGrades();
  const [view, setView] = useViewParam("v");
  const [pickedScale, setScale] = useState<Scored | null>(null);
  const [sort, setSortState] = useState<SortKey>(loadSort);
  const setSort = (k: SortKey) => {
    setSortState(k);
    try {
      localStorage.setItem(keyFor(SORT_KEY), k);
    } catch {
      /* private mode: keep it for this visit only */
    }
  };

  const allGrades = reports.flatMap((r) => gradesOf(r?.data));
  const weights = useWeights(allGrades);
  const rows: RowData[] = list.map((j, i) => {
    const r = reports[i];
    const grades = gradesOf(r?.data);
    const w = weightedItems(grades, weights.map);
    const plain = plainItems(valuesOn(grades, "numeric"));
    const items = w ?? (plain.length && !grades.some((g) => g.isWeighted && g.scale === "numeric" && g.n != null) ? plain : null);
    return { j, pending: !r || r.isPending, error: r?.isError ? r.error : null, retry: () => void r?.refetch(), report: r?.data, grades, avg: averages(grades), weighted: w ? weightedMean(w) : null, items };
  });
  const loaded = rows.filter((x) => !x.pending && !x.error);
  const withGrades = sortRows(
    rows.filter((x) => x.pending || x.error || x.grades.length),
    sort,
  );
  const without = loaded.filter((x) => !x.grades.length);
  const settled = rows.length > 0 && rows.every((x) => !x.pending);
  const hasClass = !!ratings.data?.length || (!ratings.isPending && rows.some((r) => r.report?.charts?.decimalChartData || r.report?.charts?.percentChartData));
  const hasPercent = rows.some((r) => r.avg.percent != null) || !!ratingTotals(ratings.data, "percent");
  const hasNumeric = rows.some((r) => r.avg.numeric != null) || !!ratingTotals(ratings.data, "numeric");
  const scale: Scored = hasPercent && hasNumeric ? (pickedScale ?? "numeric") : hasPercent ? "percent" : "numeric";
  const empty = settled && loaded.length === rows.length && !withGrades.length;
  const fromDiary = rows.some((r) => r.report?.fromDiary);
  const shownView = view === "klase" && (hasClass || ratings.isPending) ? "klase" : view === "jaunakas" ? "jaunakas" : "prieksmeti";

  return (
    <Page
      title="Atzīmes"
      actions={
        period.selected && !!list.length ? (
          <>
            {fromDiary && <SharedHelpButton />}
            <Menu p={period.selected} sort={sort} setSort={setSort} />
          </>
        ) : undefined
      }
    >
      {period.options.length > 1 && period.selected && (
        <div className="mb-7 flex flex-wrap items-center gap-3 max-md:mb-4">
          <Segmented label="Periods" value={period.selected.key} onChange={period.select} options={period.options.map((o) => ({ value: o.key, label: o.label }))} />
        </div>
      )}

      {period.isError ? (
        <ErrorState error={period.error} retry={() => period.refetch()} />
      ) : journals.isPending || period.isPending ? (
        <GradesSkeleton />
      ) : journals.isError ? (
        <ErrorState error={journals.error} retry={() => journals.refetch()} />
      ) : !list.length ? (
        <Empty title="Nav neviena priekšmeta žurnāla." />
      ) : settled && !loaded.length ? (
        <ErrorState error={rows[0].error} retry={() => rows.forEach((r) => r.retry())} />
      ) : empty ? (
        <Empty title="Šajā periodā vēl nav atzīmju." />
      ) : (
        <>
          <Headline rows={rows} settled={settled} ratings={ratings.data} ratingsPending={ratings.isPending} p={period.selected!} weights={weights.map} />

          <div className="mt-9 mb-3 max-md:mt-3">
            <Segmented
              label="Skats"
              value={shownView}
              onChange={(v) => setView(v === "prieksmeti" ? null : v)}
              options={[
                { value: "prieksmeti", label: "Priekšmeti" },
                ...(hasClass ? [{ value: "klase", label: "Klasē" }] : []),
                { value: "jaunakas", label: "Jaunākās" },
              ]}
            />
          </div>

          {shownView === "klase" ? (
            <ClassView rows={rows} ratings={ratings.data} pending={ratings.isPending} scale={scale} setScale={hasPercent && hasNumeric ? setScale : undefined} onOpen={(id) => subject.open(id, { t: "klase" })} />
          ) : shownView === "jaunakas" ? (
            <Recent rows={rows} settled={settled} onOpen={openGrade} />
          ) : (
            <div className="@container">
              <div className={cn(ROW, "items-center border-b py-2 text-xs text-muted-foreground sm:px-2")}>
                <span>Priekšmets</span>
                <span className="hidden md:@min-[45rem]:block">Pēdējie vērtējumi</span>
                {hasPercent && hasNumeric && (
                  <span className="justify-self-end md:hidden">
                    <ScaleSwitch value={scale} onChange={setScale} />
                  </span>
                )}
                <span className={cn("text-right", hasPercent && hasNumeric ? "max-md:hidden" : scale === "percent" && "max-md:hidden")}>Atzīmes</span>
                <span className={cn("text-right", hasPercent && hasNumeric ? "max-md:hidden" : scale === "numeric" && "max-md:hidden")}>Procenti</span>
              </div>
              <ul className="divide-y">
                {withGrades.map((x) => (
                  <SubjectRow key={subjectSlug(x.j)} row={x} fresh={x.grades.filter((g) => fresh.has(g.id)).length} cmp={cmp.get(x.j.journalId.disciplineId)} ratingsPending={ratings.isPending} scale={scale} onOpen={() => subject.open(subjectSlug(x.j))} onGrade={openGrade} />
                ))}
              </ul>
              {hasClass && <p className="mt-4 text-xs text-muted-foreground">Bultiņa: pret klases vidējo.</p>}
              {fromDiary && <FromDiaryNote shared={Math.max(0, ...rows.map((r) => r.report?.sharedAt ?? 0)) || null} />}
              {without.length > 0 && (
                <p className="mt-4 text-sm text-muted-foreground">
                  Bez atzīmēm:{" "}
                  {without.map((x, i) => (
                    <span key={subjectSlug(x.j)}>
                      {i > 0 && ", "}
                      <button type="button" className="underline-offset-2 hover:text-foreground hover:underline" onClick={() => subject.open(subjectSlug(x.j))}>
                        {x.j.name}
                      </button>
                    </span>
                  ))}
                </p>
              )}
            </div>
          )}
        </>
      )}
      <SubjectModal />
      <GradeSheet />
    </Page>
  );
}

/** Reserves the overview, both chart areas, view control, and subject rows before the first grade response. */
function GradesSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Ielādē">
      <div className="mb-7 flex items-center gap-3 max-md:mb-4" aria-hidden><Skeleton className="h-10 w-48 rounded-lg" /></div>
      <div className="grid gap-x-12 gap-y-6 max-md:gap-y-4 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="grid grid-cols-2 gap-4 md:gap-8" aria-hidden>
          {[0, 1].map((i) => <div key={i} className="space-y-2"><Skeleton className="h-4 w-28" /><Skeleton className="h-10 w-20" /><Skeleton className="h-3 w-24" /></div>)}
        </div>
        <div className="grid gap-5 md:grid-cols-2" aria-hidden>
          {[0, 1].map((i) => <div key={i}><Skeleton className="mb-2 h-4 w-40" /><Skeleton className="h-32 w-full rounded-lg md:h-40" /></div>)}
        </div>
      </div>
      <div className="mt-9 mb-3 max-md:mt-3" aria-hidden><Skeleton className="h-10 w-72 max-w-full rounded-lg" /></div>
      <div className="@container" aria-hidden>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-b py-2 md:grid-cols-[minmax(0,1fr)_6rem_6rem]">
          <Skeleton className="h-4 w-24" /><Skeleton className="h-4 w-16 justify-self-end" />
        </div>
        <ul className="divide-y">
          {Array.from({ length: 8 }, (_, i) => <li key={i} className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-3 md:grid-cols-[minmax(0,1fr)_6rem_6rem]" aria-hidden><Skeleton className="h-5 w-36 max-w-full" /><Skeleton className="h-6 w-12 justify-self-end rounded-full" /></li>)}
        </ul>
      </div>
    </div>
  );
}

/** Shown when the grades were put together from the diary (no Ģimenes komplekts): where the numbers come from. */
export function FromDiaryNote({ shared }: { shared: number | null }) {
  return (
    <p className="mt-6 flex max-w-[66ch] items-start gap-1 text-sm text-muted-foreground">
      <span className="pt-1.5">
        {shared
          ? `Klases vidējās (${dayMonthShort(new Date(shared))}) var nedaudz atšķirties no E-klases.`
          : "Salīdzinājuma ar klasi vēl nav."}
      </span>
      <SharedHelpButton className="size-8 shrink-0 text-muted-foreground pointer-coarse:size-11" />
    </p>
  );
}

/** The average a subject sorts by: the weighted one where there is one, as shown in the row. */
const rowValue = (r: RowData) => r.weighted ?? sortValue(r.grades);

function sortRows(rows: RowData[], key: SortKey) {
  const byName = (a: RowData, b: RowData) => a.j.name.localeCompare(b.j.name, "lv");
  const lastOf = (r: RowData) => r.grades[r.grades.length - 1]?.date ?? "";
  // Rows still loading or without a numeric value (-1) stay at the end either way.
  const low = (r: RowData) => (r.pending || r.error ? Infinity : rowValue(r) < 0 ? 1e9 : rowValue(r));
  return [...rows].sort((a, b) => {
    if (key === "avg") return rowValue(b) - rowValue(a) || byName(a, b);
    if (key === "low") return low(a) - low(b) || byName(a, b);
    if (key === "new") return lastOf(b).localeCompare(lastOf(a)) || byName(a, b);
    return byName(a, b);
  });
}

// ---------------------------------------------------------------- headline

function Headline({ rows, settled, ratings, ratingsPending, p, weights }: { rows: RowData[]; settled: boolean; ratings: RatingsEntry[] | null | undefined; ratingsPending: boolean; p: PeriodOption; weights: Map<number, number> }) {
  const showPlain = useShowPlainAvg();
  const roomy = useMedia("(min-width: 768px)");
  if (!settled || ratingsPending)
    return (
      <div className="min-h-64 max-md:min-h-40" aria-busy>
        <Loading lines={4} />
      </div>
    );
  const of = (s: Scored) => {
    const total = ratingTotals(ratings, s);
    // E-klase's own total (mean of subject averages) when available; the same sum done here otherwise.
    return { total, value: total?.student ?? mean(rows.map((r) => r.avg[s]).filter((n): n is number => n != null)) };
  };
  const numeric = of("numeric");
  const percent = of("percent");
  const weightedTotal = ratingTotals(ratings, "weighted");
  const ws = rows.map((r) => r.weighted).filter((n): n is number => n != null);
  const weighted = ws.length ? { total: weightedTotal, value: weightedTotal?.student ?? mean(ws)! } : null;
  if (numeric.value == null && percent.value == null) return null;
  const week = (s: Scored) => recentChange(trend(rows.map((r) => r.grades), s), RECENT_DAYS);

  // Both charts are always on the page. The grade one draws the weighted average, like the figure above it, and the
  // plain one only where nothing is weighted.
  const subjects = rows.map((r) => r.grades);
  const charts = [
    { s: "numeric" as const, title: weighted ? "Svērtā vidējā laika gaitā" : "Vidējā atzīme laika gaitā", kind: weighted ? ("weighted" as const) : undefined, line: trend(subjects, "numeric", weighted ? weights : undefined), klass: (weighted ?? numeric).total?.klass },
    { s: "percent" as const, title: "Vidēji procentos laika gaitā", kind: undefined, line: trend(subjects, "percent"), klass: percent.total?.klass },
  ].filter((c) => c.line.length > 0);

  return (
    <section aria-label="Vidējie kopā" className={cn("grid gap-x-12 gap-y-6 max-md:gap-y-4", charts.length === 1 && "lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]")}>
      <div className={cn("grid grid-cols-2 content-start gap-x-6 max-md:gap-x-4", charts.length === 2 && "md:gap-x-10")}>
        {weighted ? (
          <Figure big label="Svērtā vidējā" value={weighted.value} scale="numeric" klass={weighted.total?.klass} />
        ) : (
          numeric.value != null && <Figure big label="Vidējā atzīme" value={numeric.value} scale="numeric" klass={numeric.total?.klass} change={week("numeric")} />
        )}
        {percent.value != null && <Figure big label="Vidēji procentos" value={percent.value} scale="percent" klass={percent.total?.klass} change={week("percent")} />}
        {weighted && showPlain && numeric.value != null && (
          <div className="col-span-2 mt-4 max-md:mt-2">
            <Figure label="Parastā vidējā" value={numeric.value} scale="numeric" klass={numeric.total?.klass} change={week("numeric")} />
          </div>
        )}
      </div>
      {charts.length > 0 && (
        <div className={cn("grid min-w-0 gap-x-10 gap-y-5", charts.length === 2 && "md:grid-cols-2")}>
          {charts.map((c) => (
            <div key={c.s} className="min-w-0">
              <h2 className="mb-1 text-sm font-medium text-muted-foreground">{c.title}</h2>
              <LineChart label={c.title} kind={c.kind} scale={c.s} from={p.from} to={p.to} avg={c.line} classAvg={c.klass} height={roomy ? 150 : 120} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const RECENT_DAYS = 7;

/**
 * How the total moved over the last `days` days, when grades came in then and there was a total before.
 * Undefined for a past period (nothing recent) or when every grade is recent (nothing to compare with).
 */
function recentChange(line: TrendPoint[], days: number) {
  const since = isoDate(addDays(new Date(), -days));
  const last = line[line.length - 1];
  const before = line.filter((p) => p.date <= since).pop();
  if (!last || !before || last.date <= since) return undefined;
  return { from: before.value, to: last.value, days };
}

// ---------------------------------------------------------------- subjects

/** Ids of grades E-klase flags as new that haven't been opened on this device (as on Today). */
function useUnseenGrades() {
  const summary = useSummary();
  const { isSeen } = useGradesSeen();
  return new Set((summary.data?.evaluations ?? []).filter((e) => e.isNew && !e.isNonAttendance && !isSeen(e.id)).map((e) => e.id));
}

function SubjectRow({ row, fresh, cmp, ratingsPending, scale, onOpen, onGrade }: { row: RowData; /** How many of its grades are new. */ fresh: number; cmp?: SubjectComparison; ratingsPending: boolean; /** The scale phones show; a subject with none of it shows nothing there. */ scale: Scored; onOpen: () => void; onGrade: (id: number) => void }) {
  const { j, grades, avg, pending, error, report, retry } = row;
  const showPlain = useShowPlainAvg();
  const goal = useGoal(j.journalId.disciplineId);
  const preload = useGradePreload();
  // 28px pills make percentages hard to read where there is room for bigger ones.
  const roomy = useMedia("(min-width: 768px)");
  // Phones: only the picked scale, last 5 of it (words like "ns" count as grades, never as percentages), and nothing
  // from the other scale even if the subject has none of this one. Wider screens: the last 6 of everything.
  // One list, each pill hidden where it isn't shown.
  const phone = scale;
  const onScale = grades.filter((g) => (phone === "percent" ? g.scale === "percent" : g.scale !== "percent"));
  const wide = new Set(grades.slice(-6));
  const narrow = new Set(onScale.slice(-5));
  const last = grades.filter((g) => wide.has(g) || narrow.has(g));
  return (
    <li className={cn(ROW, "relative isolate items-center gap-y-1.5 py-2.5 before:absolute before:inset-x-0 before:inset-y-0.5 before:-z-10 before:rounded-lg hover:before:bg-accent sm:px-2")}>
      <button type="button" onClick={onOpen} className="flex min-h-8 min-w-0 items-center gap-2.5 text-left font-medium after:absolute after:inset-0">
        <SubjectDot name={j.name} />
        <span className="grid min-w-0">
          <span className="line-clamp-2 leading-snug">{j.name}</span>
          {goal != null && (
            <span className="text-xs leading-snug font-normal text-muted-foreground">
              Mērķis {fmtAvg(goal, "numeric")}
              {row.items && `: ${goalNote(row.items, goal)}`}
            </span>
          )}
        </span>
        {fresh > 0 && (
          <span className="shrink-0 text-sm">
            <Mark>{plural(fresh, "jauna", "jaunas")}</Mark>
          </span>
        )}
      </button>
      {pending ? (
        <span className="h-4 w-16 animate-pulse justify-self-end rounded bg-muted md:col-span-2 md:w-auto md:justify-self-stretch md:@min-[45rem]:col-span-3" aria-label="Ielādē" />
      ) : error ? (
        <span className="relative z-10 col-span-full flex flex-wrap items-center gap-2 text-sm text-destructive md:col-span-2 md:@min-[45rem]:col-span-3">
          {errorMessage(error)}
          <Button size="sm" variant="outline" onClick={retry} className="text-foreground">
            Mēģināt vēlreiz
          </Button>
        </span>
      ) : (
        <>
          <span className="order-last col-span-full flex flex-wrap gap-1.5 pl-5 md:@min-[45rem]:order-none md:@min-[45rem]:col-span-1 md:@min-[45rem]:pl-0">
            {last.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onGrade(g.id)}
                {...preload(g.id)}
                aria-label={`${j.name}, ${g.lessonType}, ${dayMonthShort(g.date)}: ${g.value}${g.isWeighted ? ", svērts" : ""}`}
                className={cn("relative z-10 rounded-lg hover:ring-2 hover:ring-ring pointer-coarse:pointer-events-none", !narrow.has(g) && "max-md:hidden", !wide.has(g) && "md:hidden")}
              >
                <Grade value={g.value} test={g.isTest} size={roomy ? "md" : "sm"} weighted={g.isWeighted} compact />
              </button>
            ))}
          </span>
          {(["numeric", "percent"] as const).map((s) => {
            const hide = s !== phone && "max-md:hidden";
            if (s === "numeric" && row.weighted != null) return <WeightedAvg key={s} className={hide || undefined} weighted={row.weighted} plain={showPlain ? avg.numeric : null} klass={ratingsPending ? undefined : (cmp?.weighted?.klass ?? report?.charts?.weightedChartData?.averageClassEvaluation?.value)} />;
            const value = avg[s];
            const klass = ratingsPending ? undefined : compareOn(s, cmp, report)?.klass;
            return (
              <span key={s} className={cn("flex flex-col items-end", hide)}>
                {value != null && (
                  <>
                    <span className="font-semibold tabular-nums">
                      <span className="visually-hidden">{s === "numeric" ? "Vidējā atzīme " : "Vidēji procentos "}</span>
                      {fmtAvg(value, s)}
                    </span>
                    {klass != null && (
                      <span className="text-xs">
                        <span className="visually-hidden">pret klasi </span>
                        <Delta from={klass} to={value} scale={s} />
                      </span>
                    )}
                  </>
                )}
              </span>
            );
          })}
        </>
      )}
    </li>
  );
}

/** A subject with weighted grades: the weighted average (as E-klase's "Svērtā"); the plain one under it only when asked for in the preferences. */
function WeightedAvg({ weighted, plain, klass, className }: { weighted: number; plain: number | null; klass?: number; className?: string }) {
  return (
    <span className={cn("flex flex-col items-end", className)}>
      <span className="inline-flex items-center gap-1 font-semibold tabular-nums" title="Svērtā vidējā">
        <Scale className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={2.25} aria-hidden />
        <span className="visually-hidden">Svērtā vidējā </span>
        {fmtAvg(weighted, "numeric")}
      </span>
      {klass != null && (
        <span className="text-xs">
          <span className="visually-hidden">pret klasi </span>
          <Delta from={klass} to={weighted} scale="numeric" />
        </span>
      )}
      {plain != null && (
        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums max-md:hidden" title="Parastā vidējā">
          <span className="visually-hidden">Parastā vidējā </span>
          parastā {fmtAvg(plain, "numeric")}
        </span>
      )}
    </span>
  );
}

// ---------------------------------------------------------------- recent

const PAGE = 20;

/** Every grade of the period, most recently entered first. */
function Recent({ rows, settled, onOpen }: { rows: RowData[]; settled: boolean; onOpen: (id: number) => void }) {
  const [n, setN] = useState(PAGE);
  if (!settled) return <Loading lines={6} />;
  const items = rows.flatMap((r) => r.grades.map((g) => ({ g, name: r.j.name }))).sort((a, b) => b.g.created.localeCompare(a.g.created) || b.g.id - a.g.id);
  const names = new Map(items.map(({ g, name }) => [g, name]));
  return (
    <div>
      <GradeList grades={items.slice(0, n).map((x) => x.g)} subjectOf={(g) => names.get(g) ?? ""} onOpen={onOpen} />
      {items.length > n && (
        <Button variant="outline" className="mt-4 pointer-coarse:h-11" onClick={() => setN(items.length)}>
          Rādīt vēl {plural(items.length - n, "vērtējumu", "vērtējumus")}
        </Button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- menu

function Menu({ p, sort, setSort }: { p: PeriodOption; sort: SortKey; setSort: (k: SortKey) => void }) {
  // E-klase's own report button asks for the whole school year, 1 Sep to 31 Aug, whatever period is selected here.
  const startYear = Number(p.from.slice(0, 4)) - (Number(p.from.slice(5, 7)) < 9 ? 1 : 0);
  const range = { from: `${startYear}-09-01`, to: `${startYear + 1}-08-31` };
  const qc = useQueryClient();
  // E-klase's own site always names the profile for this report; without it the endpoint answers 500. With the
  // current year selected the app keeps no profile (the default applies), so ask which one that is.
  const identity = async (): Promise<Record<string, string>> => {
    const sel = getProfile() ?? (await qc.fetchQuery({ queryKey: ["profile", "by-year"], queryFn: () => ek<ProfilesByYear>("/user/profiles/by-year"), staleTime: 10 * 60_000 })).defaultProfile;
    return sel ? { "x-profile-id": String(sel.profileId), "x-class-id": String(sel.classId) } : {};
  };
  const pdf = () =>
    toast.promise(identity().then((h) => download("/evaluation-reports", range, `atzimes-${range.from}-${range.to}.pdf`, h)), {
      loading: "Gatavo atzīmju izrakstu…",
      success: "Atzīmju izraksts lejupielādēts.",
      error: (e) => `Neizdevās lejupielādēt: ${errorMessage(e)}`,
    });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-lg" aria-label="Kārtošana un izraksts" className="text-muted-foreground pointer-coarse:size-11">
          <Ellipsis aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="text-muted-foreground">Kārtot priekšmetus</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as SortKey)}>
          <DropdownMenuRadioItem value="abc">Pēc nosaukuma</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="avg">No augstākās vidējās</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="low">No zemākās vidējās</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="new">Pēc jaunākās atzīmes</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={pdf} className="pointer-coarse:min-h-11">
          <Download aria-hidden />
          Atzīmju izraksts (PDF)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
