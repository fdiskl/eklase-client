import { CircleHelp } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { dayMonth, fmtNum, fullDate, isoDate, parseDate, plural, sameDay } from "../../lib/format";
import { isParentUser, said } from "../../lib/children";
import { useUser } from "../../lib/queries";
import { useSubjectColors } from "../../lib/subjects";
import { Subject } from "../../ui/Card";
import { Button, Chevron, Segmented, Tag } from "../../ui/Controls";
import { Row, Ruled } from "../../ui/List";
import { Modal } from "../../ui/Modal";
import { Page, Section } from "../../ui/Page";
import { Empty, Query } from "../../ui/States";
import { ApplicationModal, Applications, ApplyModal } from "./Applications";
import { useApplications, isUnavailable } from "./applicationData";
import { Calendar } from "./Calendar";
import { bySubject, defaultPeriod, DISCIPLINE_TYPE, EXCUSE_TYPE, FILL, flatten, REASON, useExcuses, usePeriods, useStats, type SubjectTally } from "./data";
import type { AbsenceExcuse, AttendanceStats, StudyPeriod } from "./types";

type Reason = keyof typeof REASON;
const REASONS = Object.keys(REASON) as Reason[];

const lessons = (n: number) => plural(n, "stunda", "stundas");

/** Rows reach 8px past the heading for the hover area; their dividers stop at the heading's ends. */
const INSET_RULES = "-mx-2 [&>li]:border-b-0 [&>li:not(:last-child)]:after:absolute [&>li]:after:inset-x-2 [&>li]:after:bottom-0 [&>li]:after:h-px [&>li:not(:last-child)]:after:bg-border";

type Open = { subject: string | null; excuse: string | null; day: string | null; set: (key: "subject" | "excuse" | "day", v: string | null) => void };

export default function Attendance() {
  const [params, setParams] = useSearchParams();
  const periods = usePeriods();
  const [help, setHelp] = useState(false);
  const u = useUser().data;
  const parent = isParentUser(u);
  const canApply = parent && !u?.isArchived;
  const closed = isUnavailable(useApplications().error);

  const set = (k: string, v: string | null, replace = false) => {
    const next = new URLSearchParams(params);
    if (v === null) next.delete(k);
    else next.set(k, v);
    setParams(next, { replace });
  };
  const open: Open = { subject: params.get("subject"), excuse: params.get("excuse"), day: params.get("day"), set: (k, v) => set(k, v, v === null) };

  return (
    <Page
      title="Kavējumi"
      actions={
        <>
          {canApply && !closed && (
            <Button variant="primary" onClick={() => set("apply", "1")}>
              <span>
                Pieteikt<span className="max-[359px]:sr-only"> kavējumu</span>
              </span>
            </Button>
          )}
          <Button variant="icon" aria-label="Ko nozīmē apzīmējumi?" title="Ko nozīmē apzīmējumi?" onClick={() => setHelp(true)}>
            <CircleHelp aria-hidden className="size-5" />
          </Button>
        </>
      }
    >
      {parent && <Applications onOpen={(id) => set("app", String(id))} />}
      <Query q={periods} lines={2}>
        {(ps) => {
          if (!ps.length) return <Empty title="Mācību gads vēl nav sācies." hint="Kavējumi parādīsies, kad sāksies pirmais semestris." />;
          const period = ps.find((p) => p.name === params.get("p")) ?? defaultPeriod(ps)!;
          return (
            <>
              {ps.length > 1 && (
                <div className="mb-8">
                  <Segmented
                    label="Periods"
                    value={period.name}
                    onChange={(v) => set("p", v === defaultPeriod(ps)?.name ? null : v, true)}
                    options={ps.map((p) => ({ value: p.name, label: p.name }))}
                  />
                </div>
              )}
              <PeriodView period={period} open={open} />
            </>
          );
        }}
      </Query>
      <Modal open={help} onClose={() => setHelp(false)} title="Ko nozīmē apzīmējumi?">
        <Codes />
      </Modal>
      {canApply && (
        <ApplyModal
          u={u!}
          open={params.has("apply")}
          onClose={() => set("apply", null, true)}
          onDone={(a) => {
            const next = new URLSearchParams(params);
            next.delete("apply");
            if (a?.id) next.set("app", String(a.id));
            setParams(next, { replace: true });
          }}
        />
      )}
      {parent && <ApplicationModal id={Number(params.get("app")) || null} onClose={() => set("app", null, true)} readOnly={!canApply} />}
    </Page>
  );
}

function PeriodView({ period, open }: { period: StudyPeriod; open: Open }) {
  const stats = useStats(period);
  const excuses = useExcuses(period);
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 gap-y-10 min-[1100px]:grid-cols-[18rem_minmax(0,1fr)]">
        <Query q={stats} lines={6}>
          {(st) => <Stats stats={st} period={period} />}
        </Query>
        {stats.data && <Days stats={stats.data} period={period} open={open} />}
      </div>
      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 gap-y-10 min-[1100px]:grid-cols-[repeat(2,minmax(0,1fr))]">
        {stats.data && <Subjects stats={stats.data} open={open} />}
        <Section title="Attaisnojumi" count={excuses.data?.length || undefined}>
          <Query q={excuses} lines={2}>
            {(xs) =>
              xs.length ? <Excuses xs={xs} open={open} /> : <p className="py-3 text-muted-foreground">Šajā periodā nav reģistrētu attaisnojumu. {said("Tos ieraksta vecāki vai klases audzinātājs.", "Tos ieraksta klases audzinātājs, arī pēc tava pieteikuma.")}</p>
            }
          </Query>
        </Section>
      </div>
    </>
  );
}

function Stats({ stats, period }: { stats: AttendanceStats; period: StudyPeriod }) {
  const types = stats.disciplineTypes ?? [];
  const sum = (k: "total" | "sicknessCount" | "otherCount" | "nonJustifiedCount" | "attendableLessonsCount") => types.reduce((a, t) => a + (t[k] ?? 0), 0);
  const total = sum("total");
  const attendable = sum("attendableLessonsCount");

  if (!total && !flatten(stats).length) {
    return (
      <div>
        <p className="text-2xl font-bold">Neviena kavēta stunda</p>
        <p className="mt-1 text-muted-foreground">{attendable ? `Visas ${attendable} stundas apmeklētas.` : "Kavējumu nav."}</p>
      </div>
    );
  }

  const missedTypes = types.filter((t) => t.total > 0);
  const where = period.name === "Gads" ? "šajā mācību gadā" : period.name.replace("semestris", "semestrī");
  const reasons: Record<Reason, number> = { sickness: sum("sicknessCount"), other: sum("otherCount"), unjustified: sum("nonJustifiedCount") };

  return (
    <section aria-label="Kopsavilkums" className="max-w-xl">
      <p className="flex items-baseline gap-2.5">
        <span className="text-[length:var(--t-2xl)] leading-none font-bold tracking-tight tabular-nums">{total}</span>
        <span className="text-lg font-semibold">{total % 10 === 1 && total % 100 !== 11 ? "kavēta stunda" : "kavētas stundas"}</span>
      </p>
      {attendable > 0 && (
        <p className="mt-2 text-muted-foreground">
          {fmtNum((total / attendable) * 100)}% no {attendable} stundām {where}
        </p>
      )}
      {total > 0 && (
        <span className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
          {REASONS.filter((k) => reasons[k] > 0).map((k) => (
            <span key={k} className={cn("h-full min-w-1", FILL[k])} style={{ flexGrow: reasons[k] }} />
          ))}
        </span>
      )}
      <dl className="mt-3 flex flex-wrap gap-x-7 gap-y-1">
        {REASONS.map((k) => (
          <div key={k} className={cn("flex items-center gap-2", !reasons[k] && "text-muted-foreground")}>
            <dt className="flex items-center gap-2">
              <Swatch k={k} />
              {REASON[k].label}
            </dt>
            <dd className={cn("tabular-nums", reasons[k] > 0 && "font-bold")}>{reasons[k]}</dd>
          </div>
        ))}
      </dl>
      {missedTypes.some((t) => t.type !== "MandatoryContent") && (
        <ul className="mt-3 text-sm text-muted-foreground">
          {missedTypes.map((t) => (
            <li key={t.type}>
              {DISCIPLINE_TYPE[t.type] ?? t.type}: {t.total}
              {t.attendableLessonsCount ? ` no ${t.attendableLessonsCount}` : ""}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The period day by day, so a run of sick days or a habit (every Monday) shows at a glance. */
function Days({ stats, period, open }: { stats: AttendanceStats; period: StudyPeriod; open: Open }) {
  useSubjectColors();
  const all = flatten(stats);
  if (!all.length) return null;
  const items = open.day ? all.filter((a) => isoDate(parseDate(a.date)) === open.day) : [];
  return (
    <div>
      <Section title="Pa dienām">
        <div className="pt-3">
          <Calendar period={period} absences={all} onDay={(d) => open.set("day", d)} />
          <p className="mt-4 text-sm text-muted-foreground">Jo augstāka josla zem datuma, jo vairāk stundu tajā dienā kavētas. Krāsa rāda iemeslu.</p>
        </div>
      </Section>
      <Modal open={items.length > 0} onClose={() => open.set("day", null)} title={open.day && fullDate(open.day)} description={items.length > 0 && `Kavētas ${lessons(items.length)}.`}>
        <Ruled className="-mx-2 -my-3">
          {items.map((a) => (
            <Row key={a.id} lead={<Tag>{a.value}</Tag>} trail={<Why k={a.reason} />}>
              <Subject name={a.subject} className="flex font-medium" />
            </Row>
          ))}
        </Ruled>
      </Modal>
    </div>
  );
}

const Why = ({ k }: { k: Reason }) => (
  <span className="flex items-center gap-2">
    <Swatch k={k} />
    {REASON[k].short}
  </span>
);

const Swatch = ({ k }: { k: Reason }) => <span className={cn("size-2.5 shrink-0 rounded-[3px]", FILL[k])} aria-hidden />;

function Subjects({ stats, open }: { stats: AttendanceStats; open: Open }) {
  useSubjectColors();
  const subjects = bySubject(flatten(stats));
  if (!subjects.length) return null;
  const max = subjects[0].total;
  const selected = subjects.find((x) => x.subject === open.subject);
  return (
    <Section title="Pa priekšmetiem" count={subjects.length}>
      <Ruled className={INSET_RULES}>
        {subjects.map((x) => (
          <Row key={x.subject} onClick={() => open.set("subject", x.subject)} trail={<Trail><span className="text-base font-bold text-foreground tabular-nums">{x.total}</span></Trail>}>
            <Subject name={x.subject} className="flex font-medium" />
            <Bar t={x} max={max} />
          </Row>
        ))}
      </Ruled>
      <Modal open={!!selected} onClose={() => open.set("subject", null)} title={selected && <Subject name={selected.subject} />} description={selected && subjectSummary(selected)}>
        {selected && (
          <Ruled className="-mx-2 -my-3">
            {selected.items.map((a) => (
              <Row key={a.id} lead={<Tag>{a.value}</Tag>} trail={<Why k={a.reason} />}>
                {fullDate(a.date)}
              </Row>
            ))}
          </Ruled>
        )}
      </Modal>
    </Section>
  );
}

const subjectSummary = (t: SubjectTally) => `Kavētas ${lessons(t.total)}${t.unjustified ? `, no tām ${t.unjustified} neattaisnotas` : ", visas attaisnotas"}.`;

const Trail = ({ children }: { children: React.ReactNode }) => (
  <span className="flex items-center gap-2">
    {children}
    <Chevron />
  </span>
);

/** Lessons missed in a subject by reason, on the scale of the most missed subject. */
function Bar({ t, max }: { t: SubjectTally; max: number }) {
  const parts = REASONS.filter((k) => t[k] > 0);
  const label = [lessons(t.total), ...parts.map((k) => `${REASON[k].short}: ${t[k]}`)].join(", ");
  return (
    <span className="mt-2 ml-[18px] flex h-1.5 gap-0.5 overflow-hidden rounded-full" style={{ width: `calc((100% - 18px) * ${t.total / max})` }} role="img" aria-label={label} title={label}>
      {parts.map((k) => (
        <span key={k} className={FILL[k]} style={{ flexGrow: t[k] }} />
      ))}
    </span>
  );
}

const excuseKey = (x: AbsenceExcuse) => `${x.period.from}-${x.timeCreated}`;

function excusePeriod(x: AbsenceExcuse) {
  const from = parseDate(x.period.from);
  const to = parseDate(x.period.to);
  return sameDay(from, to) ? fullDate(from) : `${dayMonth(from)} – ${dayMonth(to)}`;
}

function Excuses({ xs, open }: { xs: AbsenceExcuse[]; open: Open }) {
  const selected = xs.find((x) => excuseKey(x) === open.excuse);
  return (
    <>
      <Ruled className={INSET_RULES}>
        {xs.map((x, i) => (
          <Row key={i} onClick={() => open.set("excuse", excuseKey(x))} trail={<Trail>{EXCUSE_TYPE[x.type] ?? x.type}</Trail>}>
            <span className="block font-medium">{excusePeriod(x)}</span>
            {x.notes && <span className="block truncate text-sm text-muted-foreground">{x.notes.trim()}</span>}
          </Row>
        ))}
      </Ruled>
      <Modal open={!!selected} onClose={() => open.set("excuse", null)} title={selected && excusePeriod(selected)} description={selected && (EXCUSE_TYPE[selected.type] ?? selected.type)}>
        {selected && (
          <div className="grid gap-4">
            <p className="whitespace-pre-line wrap-anywhere">{selected.notes?.trim() || "Bez komentāra."}</p>
            <p className="text-sm text-muted-foreground">
              Ierakstīja {selected.authorName}, {dayMonth(selected.timeCreated)}.
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}

function Codes() {
  const items: [React.ReactNode, string][] = [
    [<Tag key="n">n</Tag>, "Nebija stundā. Tā kavējumu ieraksta žurnālā."],
    [<Label key="s" k="sickness" />, "Kavējums attaisnots slimības dēļ."],
    [<Label key="o" k="other" />, "Attaisnots cita iemesla dēļ, piemēram, ārsta apmeklējums vai sacensības."],
    [<Label key="u" k="unjustified" />, `Skola nav saņēmusi attaisnojumu. ${said("Vecāki to var", "To vari")} iesniegt klases audzinātājam.`],
  ];
  return (
    <dl className="grid gap-5">
      {items.map(([name, text], i) => (
        <div key={i} className="grid gap-1 sm:grid-cols-[9rem_1fr] sm:gap-4">
          <dt className="font-semibold">{name}</dt>
          <dd className="text-muted-foreground">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

const Label = ({ k }: { k: Reason }) => (
  <span className="flex items-center gap-2">
    <Swatch k={k} />
    {REASON[k].label}
  </span>
);
