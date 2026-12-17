import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { dayMonthShort, fullDate, parseDate, plural, stripHtml, weekdayShort } from "../../lib/format";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { SubjectDot } from "../../ui/Card";
import { Mark, Segmented } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { HEADING_RULE, Page } from "../../ui/Page";
import { Empty, Query } from "../../ui/States";
import { byDay, countdown, currentTerm, daysFromToday, groupByWeek, SOON_DAYS, untilLabel, usePastTests, usePeriods, useSchedule } from "./data";
import { TestSheet } from "./TestSheet";
import type { PastTest, UpcomingTest } from "./types";

type View = "upcoming" | "past";

const MONTH = new Intl.DateTimeFormat("lv-LV", { month: "long" });

function byMonth(items: PastTest[]) {
  const m = new Map<string, PastTest[]>();
  for (const t of items) m.set(t.date.slice(0, 7), [...(m.get(t.date.slice(0, 7)) ?? []), t]);
  return [...m.entries()].map(([k, list]) => {
    const name = MONTH.format(parseDate(list[0].date));
    return { key: k, label: name.charAt(0).toUpperCase() + name.slice(1), items: list };
  });
}

export default function Tests() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "past" ? "past" : "upcoming";
  const open = params.get("test");
  useSubjectColors();

  const update = (patch: Record<string, string | null>, replace = false) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace });
  };
  const list = { openKey: open, onOpen: (k: string) => update({ test: k }), onClose: () => update({ test: null }, true) };

  return (
    <Page title="Pārbaudes darbi">
      <div className="-mt-2 mb-6">
        <Segmented<View>
          label="Kurus darbus rādīt"
          value={view}
          onChange={(v) => update({ view: v === "past" ? "past" : null, test: null }, true)}
          options={[
            { value: "upcoming", label: "Gaidāmie" },
            { value: "past", label: "Jau uzrakstītie" },
          ]}
        />
      </div>
      {view === "upcoming" ? <Upcoming {...list} /> : <Past {...list} />}
    </Page>
  );
}

interface ListProps {
  openKey: string | null;
  onOpen: (key: string) => void;
  onClose: () => void;
}

/** "Šonedēļ 2 pārbaudes darbi, nākamais rīt: Fizika" */
function Summary({ upcoming }: { upcoming: UpcomingTest[] }) {
  const thisWeek = groupByWeek(upcoming).find((g) => g.label === "Šonedēļ")?.items.length ?? 0;
  const next = upcoming[0];
  const when = untilLabel(next.date);
  return (
    <p className="mb-8 max-w-[48ch] text-lg leading-relaxed">
      {thisWeek ? (
        <>
          Šonedēļ <b>{plural(thisWeek, "pārbaudes darbs", "pārbaudes darbi")}</b>, nākamais{" "}
        </>
      ) : (
        <>Šonedēļ pārbaudes darbu nav, nākamais </>
      )}
      {isSoon(next.date) ? <Mark>{when}</Mark> : when}:{" "}
      <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
        <SubjectDot name={next.subject} />
        {next.subject}
      </span>
    </p>
  );
}

const isSoon = (date: string) => daysFromToday(date) <= SOON_DAYS;

function Upcoming({ openKey, onOpen, onClose }: ListProps) {
  const q = useSchedule();
  return (
    <Query q={q}>
      {(all) => {
        const upcoming = all
          .filter((t) => daysFromToday(t.date) >= 0)
          .sort((a, b) => a.date.localeCompare(b.date) || (a.lessonNumber ?? 0) - (b.lessonNumber ?? 0));
        if (!upcoming.length)
          return <Empty title="Nav ieplānotu pārbaudes darbu." hint="Kad skolotāji ierakstīs pārbaudes darbu grafikā vai atzīmēs to dienasgrāmatā, tas parādīsies šeit." />;
        return (
          <>
            <Summary upcoming={upcoming} />
            <div className="grid gap-10">
              {groupByWeek(upcoming).map((g) => (
                <section key={g.key} aria-label={g.label}>
                  <GroupTitle label={g.label} n={g.items.length} />
                  <ul className="grid gap-4 pt-3">
                    {byDay(g.items).map((d) => (
                      <li key={d.date} className="grid grid-cols-[3.75rem_minmax(0,1fr)] gap-3 sm:gap-5">
                        <DateLeaf date={d.date} />
                        <ul className="grid content-start gap-1.5">
                          {d.items.map((t) => (
                            <UpcomingRow key={t.key} t={t} onClick={() => onOpen(t.key)} />
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <TestSheet upcoming={upcoming.find((t) => t.key === openKey)} onClose={onClose} />
          </>
        );
      }}
    </Query>
  );
}

function GroupTitle({ label, n }: { label: string; n: number }) {
  return (
    <h2 className={cn("mb-1 flex items-baseline gap-2 pb-2 font-semibold", HEADING_RULE)}>
      {label}
      <span className="text-sm font-normal text-muted-foreground tabular-nums" aria-label={plural(n, "darbs", "darbi")}>
        {n}
      </span>
    </h2>
  );
}

/** Calendar leaf with the countdown under it; highlighted when the test is today or within two days. */
function DateLeaf({ date }: { date: string }) {
  const d = parseDate(date);
  const soon = isSoon(date);
  return (
    <div className="pt-0.5 text-center">
      <div className={cn("rounded-lg py-1.5 leading-tight", soon ? "bg-urgent text-urgent-foreground" : "bg-muted")} aria-hidden>
        <div className={cn("text-xs font-medium", !soon && "text-muted-foreground")}>{weekdayShort(d)}</div>
        <div className="text-xl font-bold tabular-nums">{d.getDate()}</div>
      </div>
      <p className={cn("mt-1 text-xs", soon ? "font-semibold" : "text-muted-foreground")}>
        <span className="sr-only">{fullDate(date)}, </span>
        {countdown(date)}
      </p>
    </div>
  );
}

function UpcomingRow({ t, onClick }: { t: UpcomingTest; onClick: () => void }) {
  const topic = stripHtml(t.description?.text);
  return (
    <li style={subjectStyle(t.subject)}>
      <button
        type="button"
        onClick={onClick}
        className="relative grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 rounded-lg bg-[color-mix(in_srgb,var(--subj)_9%,var(--sheet))] py-3 pr-4 pl-6 text-left before:absolute before:inset-y-2.5 before:left-2.5 before:w-1 before:rounded-full before:bg-(--subj) before:content-[''] hover:bg-[color-mix(in_srgb,var(--subj)_16%,var(--sheet))]"
      >
        <span className="grid min-w-0 gap-x-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-center">
          <span className="truncate font-semibold">{t.subject}</span>
          <span className="line-clamp-2 text-sm text-muted-foreground lg:text-base lg:text-foreground">{topic || <span className="text-muted-foreground">Tēma nav norādīta</span>}</span>
        </span>
        {!!t.lessonNumber && <span className="text-sm whitespace-nowrap text-muted-foreground">{t.lessonNumber}. st.</span>}
      </button>
    </li>
  );
}

function Past({ openKey, onOpen, onClose }: ListProps) {
  const periods = usePeriods();
  const term = currentTerm(periods.data);
  const range = useMemo(() => {
    if (!term) return null;
    const to = parseDate(term.datePeriod.to);
    const now = new Date();
    return { from: parseDate(term.datePeriod.from), to: to < now ? to : now };
  }, [term]);
  const q = usePastTests(range);

  if (periods.isError || (periods.isSuccess && !term)) {
    return <Empty title="Neizdevās noteikt semestri." hint="E-klase neatgrieza šī mācību gada periodus." />;
  }
  if (!range) return <Query q={periods}>{() => null}</Query>;
  return (
    <Query q={q} lines={8}>
      {(list) => {
        if (!list.length) return <Empty title="Šajā semestrī vēl nav bijis neviena pārbaudes darba." />;
        const graded = list.filter((t) => t.grade).length;
        const selected = list.find((t) => t.key === openKey);
        return (
          <>
            <p className="mb-6 text-muted-foreground">
              {term?.name ?? "Šis semestris"}: {plural(list.length, "darbs", "darbi")}, {graded} no tiem ar vērtējumu.
            </p>
            <div className="grid gap-8">
              {byMonth(list).map((g) => (
                <section key={g.key} aria-label={g.label}>
                  <GroupTitle label={g.label} n={g.items.length} />
                  <ul>
                    {g.items.map((t) => (
                      <PastRow key={t.key} t={t} onClick={() => onOpen(t.key)} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <TestSheet past={selected} onClose={onClose} />
          </>
        );
      }}
    </Query>
  );
}

function PastRow({ t, onClick }: { t: PastTest; onClick: () => void }) {
  const topic = stripHtml(t.topic?.text);
  return (
    <li className="border-b">
      <button type="button" onClick={onClick} className="-mx-2 flex min-h-16 w-[calc(100%+1rem)] items-center gap-4 rounded-lg px-2 py-2.5 text-left hover:bg-accent sm:mx-0 sm:w-full">
        <span className="w-14 shrink-0 text-sm leading-tight text-muted-foreground">
          {dayMonthShort(t.date)}
        </span>
        <span className="grid min-w-0 flex-1 gap-x-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-center">
          <span className="flex min-w-0 items-center gap-2 font-medium">
            <SubjectDot name={t.subject} />
            <span className="truncate">{t.subject}</span>
          </span>
          <span className="truncate text-sm text-muted-foreground">{topic || t.typeName}</span>
        </span>
        {t.grade ? <Grade value={t.grade.value} test label="Vērtējums" id={t.grade.id} weighted={t.grade.isWeighted} /> : <span className="text-sm text-muted-foreground">nav vērtēts</span>}
      </button>
    </li>
  );
}
