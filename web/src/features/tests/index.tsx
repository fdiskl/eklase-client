import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { fullDate, parseDate, plural, stripHtml, weekdayShort } from "../../lib/format";
import { useSubjectColors } from "../../lib/subjects";
import { Card, SubjectDot } from "../../ui/Card";
import { Segmented } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { Row, Ruled } from "../../ui/List";
import { Page } from "../../ui/Page";
import { Empty, Query } from "../../ui/States";
import { countdown, currentTerm, daysFromToday, groupByWeek, SOON_DAYS, untilLabel, usePastTests, usePeriods, useSchedule } from "./data";
import { TestSheet } from "./TestSheet";
import type { PastTest, UpcomingTest } from "./types";
import s from "./Tests.module.css";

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

/** Card heading with the count on the right. */
function GroupTitle({ label, n }: { label: string; n: number }) {
  return (
    <span className={s.groupTitle}>
      <span>{label}</span>
      <span className={s.groupCount} aria-label={plural(n, "darbs", "darbi")}>
        {n}
      </span>
    </span>
  );
}

/** "Šonedēļ 2 pārbaudes darbi, nākamais rīt — Fizika" */
function Summary({ upcoming }: { upcoming: UpcomingTest[] }) {
  const thisWeek = groupByWeek(upcoming).find((g) => g.label === "Šonedēļ")?.items.length ?? 0;
  const next = upcoming[0];
  const soon = daysFromToday(next.date) <= SOON_DAYS;
  const when = untilLabel(next.date);
  return (
    <p className={s.summary}>
      {thisWeek ? (
        <>
          Šonedēļ <b className={s.summaryNum}>{plural(thisWeek, "pārbaudes darbs", "pārbaudes darbi")}</b>, nākamais{" "}
        </>
      ) : (
        <>Šonedēļ pārbaudes darbu nav, nākamais </>
      )}
      {soon ? <mark className={s.hl}>{when}</mark> : when} —{" "}
      <span className={s.summarySubj}>
        <SubjectDot name={next.subject} />
        <b>{next.subject}</b>
      </span>
    </p>
  );
}

/** Compact date for the row's right side: weekday over day number. */
function DateBlock({ date }: { date: string }) {
  const d = parseDate(date);
  return (
    <span className={s.date} aria-hidden>
      <span className={s.wd}>{weekdayShort(d)}</span>
      <span className={s.day}>{d.getDate()}</span>
    </span>
  );
}

function Upcoming({ openKey, onOpen, onClose }: ListProps) {
  const q = useSchedule();
  return (
    <Query q={q}>
      {(all) => {
        const upcoming = all
          .filter((t) => daysFromToday(t.date) >= 0)
          .sort((a, b) => a.date.localeCompare(b.date) || (a.lessonNumber ?? 0) - (b.lessonNumber ?? 0));
        if (!upcoming.length)
          return <Empty title="Nav ieplānotu pārbaudes darbu." hint="Kad skolotāji ierakstīs pārbaudes darbu grafikā, tas parādīsies šeit." />;
        const selected = upcoming.find((t) => t.key === openKey);
        return (
          <>
            <Summary upcoming={upcoming} />
            <div className={s.stack}>
              {groupByWeek(upcoming).map((g) => (
                <Card key={g.key} flush title={<GroupTitle label={g.label} n={g.items.length} />}>
                  <Ruled className={s.list}>
                    {g.items.map((t) => (
                      <UpcomingRow key={t.key} t={t} onClick={() => onOpen(t.key)} />
                    ))}
                  </Ruled>
                </Card>
              ))}
            </div>
            <TestSheet upcoming={selected} onClose={onClose} />
          </>
        );
      }}
    </Query>
  );
}

function UpcomingRow({ t, onClick }: { t: UpcomingTest; onClick: () => void }) {
  const soon = daysFromToday(t.date) <= SOON_DAYS;
  const topic = stripHtml(t.description?.text);
  return (
    <Row
      subject={t.subject}
      onClick={onClick}
      trail={
        <span className={s.when}>
          <span className={[s.chip, soon && s.chipSoon].filter(Boolean).join(" ")}>{countdown(t.date)}</span>
          <DateBlock date={t.date} />
        </span>
      }
    >
      <span className={s.subject}>{t.subject}</span>
      <span className={topic ? s.topic : `${s.topic} ${s.none}`}>{topic || "Tēma nav norādīta"}</span>
      <span className="visually-hidden">, {fullDate(t.date)}</span>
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
      {(list) => {
        if (!list.length) return <Empty title="Šajā semestrī vēl nav bijis neviena pārbaudes darba." />;
        const graded = list.filter((t) => t.grade).length;
        const selected = list.find((t) => t.key === openKey);
        return (
          <>
            <p className={s.pastNote}>
              {term?.name ?? "Šis semestris"}: {plural(list.length, "darbs", "darbi")}, {graded} no tiem ar vērtējumu.
            </p>
            <div className={s.stack}>
              {byMonth(list).map((g) => (
                <Card key={g.key} flush title={<GroupTitle label={g.label} n={g.items.length} />}>
                  <Ruled className={s.list}>
                    {g.items.map((t) => (
                      <PastRow key={t.key} t={t} onClick={() => onOpen(t.key)} />
                    ))}
                  </Ruled>
                </Card>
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
    <Row
      subject={t.subject}
      onClick={onClick}
      trail={
        <span className={s.when}>
          <span className={s.gradeSlot}>
            {t.grade ? (
              <Grade value={t.grade.value} test label="Vērtējums" />
            ) : (
              <span className={s.noGrade} role="img" aria-label="Vēl nav vērtējuma" title="Vēl nav vērtējuma" />
            )}
          </span>
          <DateBlock date={t.date} />
        </span>
      }
    >
      <span className={s.subject}>{t.subject}</span>
      <span className={topic ? s.topic : `${s.topic} ${s.none}`}>{topic || t.typeName}</span>
      <span className="visually-hidden">, {fullDate(t.date)}</span>
    </Row>
  );
}
