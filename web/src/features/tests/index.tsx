import { CalendarPlus } from "lucide-react";
import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { dayMonthShort, fullDate, parseDate, plural, stripHtml, weekdayShort } from "../../lib/format";
import { saveIcs } from "../../lib/ics";
import { useBells } from "../../lib/local";
import { inTelegram } from "../../lib/telegram";
import { useSubjectColors } from "../../lib/subjects";
import { SubjectDot } from "../../ui/Card";
import { Button, Segmented } from "../../ui/Controls";
import { Grade, WeightBadge } from "../../ui/Grade";
import { HEADING_RULE, Page } from "../../ui/Page";
import { Empty, Query } from "../../ui/States";
import { byDay, currentTerm, daysFromToday, groupByWeek, SOON_DAYS, untilLabel, usePastTests, usePeriods, useSchedule } from "./data";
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
    <Page title="Pārbaudes darbi" actions={view === "upcoming" && !inTelegram() ? <ToCalendar /> : undefined}>
      <div className="mb-6">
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

/** Upcoming tests as a calendar file, at their lesson's time, with a reminder the day before. */
function ToCalendar() {
  const tests = (useSchedule().data ?? []).filter((t) => daysFromToday(t.date) >= 0);
  const bells = useBells();
  if (!tests.length) return null;
  const save = () => {
    saveIcs(
      tests.map((t) => ({
        key: `test|${t.key}`,
        title: `${t.subject}: pārbaudes darbs`,
        date: t.date,
        times: t.lessonNumber ? bells[t.lessonNumber] : null,
        notes: stripHtml(t.description?.text) || undefined,
        remind: 24,
      })),
      "parbaudes-darbi.ics",
    );
    toast.success(`Failā ir ${plural(tests.length, "darbs", "darbi")}`, { description: "Atver to, lai pievienotu savam kalendāram." });
  };
  return (
    <Button className="pointer-coarse:h-11" onClick={save} title="Lejupielādēt kalendāra failu (.ics)">
      <CalendarPlus aria-hidden /> Kalendāram
    </Button>
  );
}

interface ListProps {
  openKey: string | null;
  onOpen: (key: string) => void;
  onClose: () => void;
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
            <div className="grid gap-10">
              {groupByWeek(upcoming).map((g) => (
                <section key={g.key} aria-label={g.label}>
                  <GroupTitle label={g.label} n={g.items.length} />
                  <ul className="divide-y">
                    {byDay(g.items).map((d) => (
                      <li key={d.date} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 py-2 sm:gap-5">
                        <DateLeaf date={d.date} />
                        <ul className="min-w-0 divide-y">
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
    <div className="pt-1 text-center">
      <div className={cn("rounded-lg py-1.5 leading-tight", soon ? "bg-urgent text-urgent-foreground" : "bg-muted")} aria-hidden>
        <div className={cn("text-xs font-medium", !soon && "text-muted-foreground")}>{weekdayShort(d)}</div>
        <div className="text-xl font-bold tabular-nums">{d.getDate()}</div>
      </div>
      <p className={cn("mt-1 text-xs leading-tight text-balance", soon ? "font-semibold" : "text-muted-foreground")}>
        <span className="sr-only">{fullDate(date)}, </span>
        {untilLabel(date)}
      </p>
    </div>
  );
}

function UpcomingRow({ t, onClick }: { t: UpcomingTest; onClick: () => void }) {
  const topic = stripHtml(t.description?.text);
  return (
    <li className="py-0.5">
      <button type="button" onClick={onClick} className="-mx-2 grid min-h-16 w-[calc(100%+1rem)] content-center gap-x-6 gap-y-0.5 rounded-lg px-2 py-2 text-left hover:bg-accent lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-center">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="self-center">
            <SubjectDot name={t.subject} />
          </span>
          <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{t.subject}</span>
          {!!t.lessonNumber && <span className="text-sm whitespace-nowrap text-muted-foreground lg:hidden">{t.lessonNumber}. st.</span>}
        </span>
        <span className="flex min-w-0 items-baseline gap-4">
          <span className={cn("min-w-0 flex-1 wrap-anywhere", !topic && "text-muted-foreground")}>{topic || "Tēma nav norādīta"}</span>
          {!!t.lessonNumber && <span className="hidden text-sm whitespace-nowrap text-muted-foreground lg:inline">{t.lessonNumber}. st.</span>}
        </span>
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

/** What the topic adds to the row: "Pārbaudes darbs: Fizika, 1. daļa" under "Fizika" is just "1. daļa". */
function pastNote(t: PastTest) {
  let s = stripHtml(t.topic?.text).trim();
  for (const prefix of [t.typeName, "Pārbaudes darbs", t.subject, t.subject.split(" (")[0]]) {
    // Only a whole leading label: followed by punctuation or nothing.
    if (s.toLowerCase().startsWith(prefix.toLowerCase())) {
      const rest = s.slice(prefix.length);
      if (!rest || /^\s*[:,.;–-]/.test(rest)) s = rest.replace(/^[\s:,.;–-]+/, "");
    }
  }
  if (s) return s.charAt(0).toUpperCase() + s.slice(1);
  return t.typeName === "Pārbaudes darbs" ? "" : t.typeName;
}

function PastRow({ t, onClick }: { t: PastTest; onClick: () => void }) {
  const note = pastNote(t);
  return (
    <li className="border-b">
      <button type="button" onClick={onClick} className="-mx-2 flex min-h-16 w-[calc(100%+1rem)] items-center gap-4 rounded-lg px-2 py-2.5 text-left hover:bg-accent sm:mx-0 sm:w-full">
        {/* The weight goes under the date, so the grades line up down the right edge. */}
        <span className="grid w-14 shrink-0 justify-items-start gap-1 text-sm leading-tight text-muted-foreground">
          {dayMonthShort(t.date)}
          {t.grade?.isWeighted && <WeightBadge id={t.grade.id} weighted />}
        </span>
        <span className="grid min-w-0 flex-1 gap-x-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-center">
          <span className="flex min-w-0 items-center gap-2 font-medium">
            <SubjectDot name={t.subject} />
            <span className="truncate">{t.subject}</span>
          </span>
          {note && <span className="line-clamp-2 text-sm text-muted-foreground">{note}</span>}
        </span>
        {t.grade ? <Grade value={t.grade.value} test label="Vērtējums" /> : <span className="text-sm text-muted-foreground">nav vērtēts</span>}
      </button>
    </li>
  );
}
