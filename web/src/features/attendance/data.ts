import { queryOptions, useQuery, type QueryClient } from "@tanstack/react-query";
import { ek } from "../../lib/api";
import { isoDate, parseDate, plural } from "../../lib/format";
import { periodsQuery } from "../../lib/queries";
import type { AbsenceExcuse, Absence, AttendanceStats, StudyPeriod } from "./types";

export const usePeriods = () =>
  useQuery({
    ...periodsQuery,
    // Months are too fine-grained for absences; the official app also only offers terms and the year.
    // Periods that haven't started yet would always be empty, so leave them out.
    select: usable,
  });

const usable = (ps: StudyPeriod[] | null) => (ps ?? []).filter((p) => p.typeCode !== "ptid_Month" && parseDate(p.datePeriod.from) <= new Date());

const range = (p: StudyPeriod) => ({
  "datePeriodModel.from": isoDate(parseDate(p.datePeriod.from)),
  "datePeriodModel.to": isoDate(parseDate(p.datePeriod.to)),
});

const statsQuery = (p: StudyPeriod | undefined) =>
  queryOptions({
    queryKey: ["attendance", "stats", p?.datePeriod.from, p?.datePeriod.to],
    queryFn: () => ek<AttendanceStats>("/non-attendances/statistics", range(p!)),
    enabled: !!p,
  });

const excusesQuery = (p: StudyPeriod | undefined) =>
  queryOptions({
    queryKey: ["attendance", "excuses", p?.datePeriod.from, p?.datePeriod.to],
    queryFn: () => ek<AbsenceExcuse[] | null>("/absence-excuses", range(p!)),
    enabled: !!p,
  });

export const useStats = (p: StudyPeriod | undefined) => useQuery(statsQuery(p));

export const useExcuses = (p: StudyPeriod | undefined) =>
  useQuery({
    ...excusesQuery(p),
    select: (xs) => [...(xs ?? [])].sort((a, b) => b.period.from.localeCompare(a.period.from)),
  });

/** Warm the attendance page: the default period's absences and excuses. */
export async function prefetchAttendance(qc: QueryClient) {
  const p = defaultPeriod(usable(await qc.ensureQueryData(periodsQuery)));
  if (!p) return;
  await Promise.all([qc.prefetchQuery(statsQuery(p)), qc.prefetchQuery(excusesQuery(p))]);
}

/** The term containing today, else the year. */
export function defaultPeriod(ps: StudyPeriod[]): StudyPeriod | undefined {
  const now = new Date();
  return (
    ps.find((p) => p.typeCode === "ptid_Semester" && parseDate(p.datePeriod.from) <= now && now <= parseDate(p.datePeriod.to)) ??
    ps.find((p) => p.typeCode === "ptid_Year") ??
    ps[0]
  );
}

/** Every missed lesson, newest first. */
export function flatten(stats: AttendanceStats): Absence[] {
  const out: Absence[] = [];
  for (const day of stats.justified ?? [])
    for (const n of day.nonAttendances ?? [])
      out.push({ id: n.id, date: day.date, subject: n.disciplineName, value: n.value, reason: n.type === "s" ? "sickness" : "other" });
  for (const day of stats.nonJustified ?? [])
    for (const n of day.nonAttendances ?? []) out.push({ id: n.id, date: day.date, subject: n.disciplineName, value: n.value, reason: "unjustified" });
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export interface SubjectTally {
  subject: string;
  total: number;
  sickness: number;
  other: number;
  unjustified: number;
  items: Absence[];
}

/** Per-subject counts, most missed first. */
export function bySubject(list: Absence[]): SubjectTally[] {
  const m = new Map<string, SubjectTally>();
  for (const a of list) {
    const t = m.get(a.subject) ?? { subject: a.subject, total: 0, sickness: 0, other: 0, unjustified: 0, items: [] };
    t.total++;
    t[a.reason]++;
    t.items.push(a);
    m.set(a.subject, t);
  }
  return [...m.values()].sort((a, b) => b.total - a.total || a.subject.localeCompare(b.subject, "lv"));
}

/** "kavēta 1 stunda", "kavētas 3 stundas". */
export const missed = (n: number) => `${n % 10 === 1 && n % 100 !== 11 ? "kavēta" : "kavētas"} ${plural(n, "stunda", "stundas")}`;

export const REASON: Record<Absence["reason"], { label: string; short: string }> = {
  sickness: { label: "Slimība", short: "slimība" },
  other: { label: "Cits iemesls", short: "cits iemesls" },
  unjustified: { label: "Neattaisnoti", short: "neattaisnots" },
};

/** Unjustified is red because it's the one that needs action. The two justified reasons stay blue and calm;
 *  "other" is striped so they differ without relying on shade or colour vision. */
export const FILL: Record<Absence["reason"], string> = {
  sickness: "bg-primary",
  other: "bg-[repeating-linear-gradient(135deg,var(--accent)_0_2px,color-mix(in_srgb,var(--accent)_22%,var(--sheet))_2px_4px)]",
  unjustified: "bg-destructive",
};

export const DISCIPLINE_TYPE: Record<string, string> = {
  MandatoryContent: "Mācību stundas",
  InterestEducation: "Interešu izglītība",
  OptionalLesson: "Fakultatīvās nodarbības",
  ExtendedDay: "Pagarinātās dienas grupa",
};

export const EXCUSE_TYPE: Record<string, string> = {
  Sickness: "Slimība",
  Other: "Cits iemesls",
  Unjustified: "Neattaisnots",
};
