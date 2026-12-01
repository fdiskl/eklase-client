import { useQuery } from "@tanstack/react-query";
import { ek } from "../../lib/api";
import { isoDate, parseDate } from "../../lib/format";
import type { AbsenceExcuse, Absence, AttendanceStats, StudyPeriod } from "./types";

export const usePeriods = () =>
  useQuery({
    queryKey: ["attendance", "periods"],
    queryFn: () => ek<StudyPeriod[] | null>("/study-year-periods"),
    staleTime: 60 * 60_000,
    // Months are too fine-grained for absences; the official app also only offers terms and the year.
    // Periods that haven't started yet would always be empty, so leave them out.
    select: (ps) => (ps ?? []).filter((p) => p.typeCode !== "ptid_Month" && parseDate(p.datePeriod.from) <= new Date()),
  });

const range = (p: StudyPeriod) => ({
  "datePeriodModel.from": isoDate(parseDate(p.datePeriod.from)),
  "datePeriodModel.to": isoDate(parseDate(p.datePeriod.to)),
});

export const useStats = (p: StudyPeriod | undefined) =>
  useQuery({
    queryKey: ["attendance", "stats", p?.datePeriod.from, p?.datePeriod.to],
    queryFn: () => ek<AttendanceStats>("/non-attendances/statistics", range(p!)),
    enabled: !!p,
  });

export const useExcuses = (p: StudyPeriod | undefined) =>
  useQuery({
    queryKey: ["attendance", "excuses", p?.datePeriod.from, p?.datePeriod.to],
    queryFn: () => ek<AbsenceExcuse[] | null>("/absence-excuses", range(p!)),
    enabled: !!p,
    select: (xs) => [...(xs ?? [])].sort((a, b) => b.period.from.localeCompare(a.period.from)),
  });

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

export const REASON: Record<Absence["reason"], { label: string; short: string }> = {
  sickness: { label: "Slimība", short: "slimība" },
  other: { label: "Cits iemesls", short: "cits iemesls" },
  unjustified: { label: "Neattaisnoti", short: "neattaisnots" },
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
