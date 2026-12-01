import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { dayMonthShort, fullDate, parseDate, plural, stripHtml } from "../../lib/format";
import { Mark, Segmented } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { Row, Ruled } from "../../ui/List";
import { Page, Section } from "../../ui/Page";
import { Empty, Query } from "../../ui/States";
import { currentTerm, daysFromToday, groupByWeek, untilLabel, usePastTests, usePeriods, useSchedule } from "./data";
import { TestSheet } from "./TestSheet";
import type { PastTest, UpcomingTest } from "./types";
import s from "./Tests.module.css";

type View = "upcoming" | "past";

/** Two-letter weekday, as written in a paper diary. */
const WD = ["Sv", "Pr", "Ot", "Tr", "Ce", "Pk", "Se"];
const MONTH = new Intl.DateTimeFormat("lv-LV", { month: "long" });

function byMonth(tests: PastTest[]) {
  const m = new Map<string, PastTest[]>();
  for (const t of tests) m.set(t.date.slice(0, 7), [...(m.get(t.date.slice(0, 7)) ?? []), t]);
  return [...m.entries()].map(([k, items]) => {
    const name = MONTH.format(parseDate(items[0].date));
    return { key: k, label: name.charAt(0).toUpperCase() + name.slice(1), items };
  });
}

export default function Tests() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "past" ? "past" : "upcoming";
  const open = params.get("test");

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
      <div className={s.switch}>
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

/** Compact date for the row's lead: weekday over day number. */
function DateBlock({ date }: { date: string }) {
  const d = parseDate(date);
  return (
    <span className={s.date}>
      <span className={s.wd} aria-hidden>
        {WD[d.getDay()]}
      </span>
      <span className={s.day} aria-hidden>
        {d.getDate()}.
      </span>
      <span className="visually-hidden">{fullDate(d)}</span>
    </span>
  );
}

function Upcoming({ openKey, onOpen, onClose }: ListProps) {
  const q = useSchedule();
  return (
    <Query q={q}>
      {(tests) => {
        const upcoming = tests.filter((t) => daysFromToday(t.date) >= 0);
        if (!upcoming.length)
          return <Empty title="Nav ieplānotu pārbaudes darbu." hint="Kad skolotāji ierakstīs pārbaudes darbu grafikā, tas parādīsies šeit." />;
        const selected = upcoming.find((t) => t.key === openKey);
        return (
          <>
            {groupByWeek(upcoming).map((g) => (
              <Section key={g.key} title={g.label} aside={plural(g.items.length, "darbs", "darbi")}>
                <Ruled>
                  {g.items.map((t) => (
                    <UpcomingRow key={t.key} t={t} onClick={() => onOpen(t.key)} />
                  ))}
                </Ruled>
              </Section>
            ))}
            <TestSheet upcoming={selected} onClose={onClose} />
          </>
        );
      }}
    </Query>
  );
}

function UpcomingRow({ t, onClick }: { t: UpcomingTest; onClick: () => void }) {
  const soon = daysFromToday(t.date) <= 3;
  const desc = stripHtml(t.description?.text);
  const when = untilLabel(t.date);
  return (
    <Row marked={soon} lead={<DateBlock date={t.date} />} onClick={onClick} trail={soon ? <Mark>{when}</Mark> : when}>
      <span className={s.subject}>{t.subject}</span>
      <span className={s.desc}>{desc || "Tēma nav norādīta"}</span>
      <span className={s.type}>Pārbaudes darbs{t.lessonNumber ? `, ${t.lessonNumber}. stunda` : ""}</span>
    </Row>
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
      {(tests) => {
        if (!tests.length) return <Empty title="Šajā semestrī vēl nav bijis neviena pārbaudes darba." />;
        const graded = tests.filter((t) => t.grade).length;
        const selected = tests.find((t) => t.key === openKey);
        return (
          <>
            <p className={s.summary}>
              {term?.name ?? "Šis semestris"}: {plural(tests.length, "darbs", "darbi")}, {graded} no tiem ar vērtējumu.
            </p>
            {byMonth(tests).map((g) => (
              <Section key={g.key} title={g.label} aside={plural(g.items.length, "darbs", "darbi")}>
                <Ruled>
                  {g.items.map((t) => (
                    <PastRow key={t.key} t={t} onClick={() => onOpen(t.key)} />
                  ))}
                </Ruled>
              </Section>
            ))}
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
    <Row
      onClick={onClick}
      lead={
        <span className={s.gradeSlot}>
          {t.grade ? (
            <Grade value={t.grade.value} test size="sm" label="Vērtējums" />
          ) : (
            <span className={s.noGrade} role="img" aria-label="Vēl nav vērtējuma" title="Vēl nav vērtējuma" />
          )}
        </span>
      }
      trail={<span className="tnum">{dayMonthShort(t.date)}</span>}
    >
      <span className={s.subject}>{t.subject}</span>
      <span className={s.desc}>{topic || "Tēma nav norādīta"}</span>
      <span className={s.type}>{t.typeName}</span>
    </Row>
  );
}
