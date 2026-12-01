import { useSearchParams } from "react-router-dom";
import { dayMonth, fmtNum, fullDate, parseDate, plural, sameDay } from "../../lib/format";
import { useSubjectColors } from "../../lib/subjects";
import { Card, Subject } from "../../ui/Card";
import { Segmented, Tag } from "../../ui/Controls";
import { Row, Ruled } from "../../ui/List";
import { Page } from "../../ui/Page";
import { Sheet } from "../../ui/Sheet";
import { Empty, Query } from "../../ui/States";
import { bySubject, defaultPeriod, DISCIPLINE_TYPE, EXCUSE_TYPE, flatten, REASON, useExcuses, usePeriods, useStats, type SubjectTally } from "./data";
import type { AbsenceExcuse, AttendanceStats, StudyPeriod } from "./types";
import s from "./Attendance.module.css";

const lessons = (n: number) => plural(n, "stunda", "stundas");

export default function Attendance() {
  const [params, setParams] = useSearchParams();
  const periods = usePeriods();

  const set = (k: string, v: string | null, replace = false) => {
    const next = new URLSearchParams(params);
    if (v === null) next.delete(k);
    else next.set(k, v);
    setParams(next, { replace });
  };

  return (
    <Page title="Kavējumi">
      <Query q={periods} lines={2}>
        {(ps) => {
          if (!ps.length) return <Empty title="Mācību gads vēl nav sācies." hint="Kavējumi parādīsies, kad sāksies pirmais semestris." />;
          const period = ps.find((p) => p.name === params.get("p")) ?? defaultPeriod(ps)!;
          return (
            <>
              {ps.length > 1 && (
                <div className={s.switch}>
                  <Segmented
                    label="Periods"
                    value={period.name}
                    onChange={(v) => set("p", v === defaultPeriod(ps)?.name ? null : v, true)}
                    options={ps.map((p) => ({ value: p.name, label: p.name }))}
                  />
                </div>
              )}
              <PeriodView period={period} subject={params.get("subject")} onSubject={(v) => set("subject", v, v === null)} />
            </>
          );
        }}
      </Query>
    </Page>
  );
}

function PeriodView({ period, subject, onSubject }: { period: StudyPeriod; subject: string | null; onSubject: (s: string | null) => void }) {
  const stats = useStats(period);
  const excuses = useExcuses(period);
  return (
    <>
      <Query q={stats} lines={6}>
        {(st) => <Stats stats={st} period={period} subject={subject} onSubject={onSubject} />}
      </Query>
      <Card
        flush
        className={s.card}
        title={
          <span className={s.cardTitle}>
            Attaisnojumi {!!excuses.data?.length && <span className={s.cardCount}>{excuses.data.length}</span>}
          </span>
        }
      >
        <Query q={excuses} lines={2}>
          {(xs) =>
            xs.length ? (
              <Ruled className={s.list}>
                {xs.map((x, i) => (
                  <Excuse key={`${x.timeCreated}-${i}`} x={x} />
                ))}
              </Ruled>
            ) : (
              <p className={s.cardEmpty}>Šajā periodā nav reģistrētu attaisnojumu. Tos ieraksta vecāki vai klases audzinātājs.</p>
            )
          }
        </Query>
      </Card>
    </>
  );
}

function Stats({ stats, period, subject, onSubject }: { stats: AttendanceStats; period: StudyPeriod; subject: string | null; onSubject: (s: string | null) => void }) {
  const types = stats.disciplineTypes ?? [];
  const sum = (k: "total" | "sicknessCount" | "otherCount" | "nonJustifiedCount" | "attendableLessonsCount") => types.reduce((a, t) => a + (t[k] ?? 0), 0);
  const total = sum("total");
  const attendable = sum("attendableLessonsCount");
  const subjects = bySubject(flatten(stats));
  useSubjectColors();
  const open = subjects.find((x) => x.subject === subject);

  if (!total && !subjects.length) {
    return (
      <Card className={`${s.hero} ${s.card}`}>
        <p className={s.heroLabel}>{period.name}</p>
        <p className={s.allClearTitle}>Neviena kavēta stunda</p>
        <p className={s.muted}>{attendable ? `Visas ${attendable} stundas apmeklētas.` : "Kavējumu nav."}</p>
      </Card>
    );
  }

  const max = Math.max(...subjects.map((x) => x.total), 1);
  const otherTypes = types.filter((t) => t.type !== "MandatoryContent" && t.total > 0);
  const where = period.name === "Gads" ? "šajā mācību gadā" : period.name.replace("semestris", "semestrī");
  const reasons = { sickness: sum("sicknessCount"), other: sum("otherCount"), unjustified: sum("nonJustifiedCount") };

  return (
    <>
      <Card className={`${s.hero} ${s.card}`}>
        <div className={s.heroMain}>
          <p className={s.total}>
            <span className={s.totalNum}>{total}</span>
            <span>{total % 10 === 1 && total % 100 !== 11 ? "kavēta stunda" : "kavētas stundas"}</span>
          </p>
          {attendable > 0 && (
            <p className={s.share}>
              <span className={s.sharePct}>{fmtNum((total / attendable) * 100)}%</span> no {attendable} stundām {where}
            </p>
          )}
        </div>
        {attendable > 0 && <ShareBar reasons={reasons} attendable={attendable} />}
        <dl className={s.tiles}>
          <Kind k="sickness" n={reasons.sickness} />
          <Kind k="other" n={reasons.other} />
          <Kind k="unjustified" n={reasons.unjustified} />
        </dl>
        {otherTypes.length > 0 && (
          <ul className={s.types}>
            {types
              .filter((t) => t.total > 0)
              .map((t) => (
                <li key={t.type}>
                  {DISCIPLINE_TYPE[t.type] ?? t.type}: {t.total}
                  {t.attendableLessonsCount ? ` no ${t.attendableLessonsCount}` : ""}
                </li>
              ))}
          </ul>
        )}
      </Card>

      <Card
        flush
        className={s.card}
        title={
          <span className={s.cardTitle}>
            Pa priekšmetiem <span className={s.cardCount}>{subjects.length}</span>
          </span>
        }
      >
        <Legend />
        <Ruled className={s.list}>
          {subjects.map((x) => (
            <Row key={x.subject} onClick={() => onSubject(x.subject)} trail={<span className={s.count}>{x.total}</span>}>
              <Subject name={x.subject} className={s.subject} />
              <Bar t={x} max={max} />
            </Row>
          ))}
        </Ruled>
      </Card>

      <Card className={s.card}>
        <details className={s.codesBox}>
          <summary>Ko nozīmē apzīmējumi?</summary>
          <dl className={s.codes}>
            <div>
              <dt>
                <Tag>n</Tag>
              </dt>
              <dd>Nebija stundā. Tā kavējumu ieraksta žurnālā.</dd>
            </div>
            <div>
              <dt>
                <span className={`${s.swatch} ${s.sickness}`} aria-hidden />
                {REASON.sickness.label}
              </dt>
              <dd>Kavējums attaisnots slimības dēļ.</dd>
            </div>
            <div>
              <dt>
                <span className={`${s.swatch} ${s.other}`} aria-hidden />
                {REASON.other.label}
              </dt>
              <dd>Attaisnots cita iemesla dēļ, piemēram, ārsta apmeklējums vai sacensības.</dd>
            </div>
            <div>
              <dt>
                <span className={`${s.swatch} ${s.unjustified}`} aria-hidden />
                {REASON.unjustified.label}
              </dt>
              <dd>Skola nav saņēmusi attaisnojumu. Vecāki to var iesniegt klases audzinātājam.</dd>
            </div>
          </dl>
        </details>
      </Card>

      <Sheet open={!!open} onClose={() => onSubject(null)} title={open?.subject ?? ""}>
        {open && <SubjectDetail t={open} />}
      </Sheet>
    </>
  );
}

/** Missed share of all lessons, split by reason, on a full-width track. */
function ShareBar({ reasons, attendable }: { reasons: Record<keyof typeof REASON, number>; attendable: number }) {
  const parts = (Object.keys(REASON) as (keyof typeof REASON)[]).filter((k) => reasons[k] > 0);
  return (
    <span className={s.shareBar} aria-hidden>
      {parts.map((k) => (
        <span key={k} className={`${s.seg} ${s[k]}`} style={{ width: `${(reasons[k] / attendable) * 100}%` }} />
      ))}
    </span>
  );
}

function Kind({ k, n }: { k: keyof typeof REASON; n: number }) {
  return (
    <div className={`${s.kind} ${n ? "" : s.kindZero}`}>
      <dt>
        <span className={`${s.swatch} ${s[k]}`} aria-hidden />
        {REASON[k].label}
      </dt>
      <dd className="tnum">{n}</dd>
    </div>
  );
}

function Legend() {
  return (
    <p className={s.legend} aria-hidden>
      {(Object.keys(REASON) as (keyof typeof REASON)[]).map((k) => (
        <span key={k}>
          <span className={`${s.swatch} ${s[k]}`} />
          {REASON[k].short}
        </span>
      ))}
    </p>
  );
}

function Bar({ t, max }: { t: SubjectTally; max: number }) {
  const parts = (["sickness", "other", "unjustified"] as const).filter((k) => t[k] > 0);
  const label = [lessons(t.total), ...parts.map((k) => `${REASON[k].short}: ${t[k]}`)].join(", ");
  return (
    <span className={s.bar} role="img" aria-label={label}>
      {parts.map((k) => (
        <span key={k} className={`${s.seg} ${s[k]}`} style={{ width: `${(t[k] / max) * 100}%` }} />
      ))}
    </span>
  );
}

function SubjectDetail({ t }: { t: SubjectTally }) {
  return (
    <>
      <p className={s.muted}>
        Kavētas {lessons(t.total)}
        {t.unjustified ? `, no tām ${t.unjustified} neattaisnotas` : ", visas attaisnotas"}.
      </p>
      <Ruled className={s.days}>
        {t.items.map((a) => (
          <Row key={a.id} lead={<Tag>{a.value}</Tag>} trail={REASON[a.reason].short}>
            {fullDate(a.date)}
          </Row>
        ))}
      </Ruled>
    </>
  );
}

function Excuse({ x }: { x: AbsenceExcuse }) {
  const from = parseDate(x.period.from);
  const to = parseDate(x.period.to);
  const when = sameDay(from, to) ? fullDate(from) : `${dayMonth(from)} – ${dayMonth(to)}`;
  return (
    <Row trail={<Tag>{EXCUSE_TYPE[x.type] ?? x.type}</Tag>}>
      <span className={s.when}>{when}</span>
      {x.notes && <span className={s.note}>{x.notes.trim()}</span>}
      <span className={s.by}>
        Ierakstīja {x.authorName}, {dayMonth(x.timeCreated)}
      </span>
    </Row>
  );
}
