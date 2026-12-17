// Dates are always computed relative to today, so the mock never goes stale.
export const DAY = 86_400_000;

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const today = () => startOfDay(new Date());
const p2 = (n: number) => String(n).padStart(2, "0");
/** YYYY-MM-DD (local) */
export const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
/** Zone-less API timestamp, midnight. */
export const stamp = (d: Date) => `${iso(d)}T00:00:00`;
/** Zone-less API timestamp with a time of day. */
export const stampAt = (d: Date, h: number, m = 0, s = 0) => `${iso(d)}T${p2(h)}:${p2(m)}:${p2(s)}.${String(h * 7 + m).padStart(3, "0")}`;
export const parse = (s: string) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s)!;
  return new Date(+m[1], +m[2] - 1, +m[3]);
};
/** 0 = Monday … 6 = Sunday */
export const weekday = (d: Date) => (d.getDay() + 6) % 7;
export const startOfWeek = (d: Date) => addDays(startOfDay(d), -weekday(d));
export const dayNumber = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
export const endOfDayStamp = (d: Date) => `${iso(d)}T23:59:59.997`;

export interface Year {
  id: number;
  name: string;
  start: Date;
  end: Date;
  isCurrent: boolean;
}

/** The study year (1 Sep – 31 Aug) that began `offset` years before the current one. */
export function studyYear(offset = 0): Year {
  const t = today();
  const startYear = (t.getMonth() >= 8 ? t.getFullYear() : t.getFullYear() - 1) - offset;
  return {
    id: 30000 + startYear,
    name: `${startYear}./${startYear + 1}. m.g.`,
    start: new Date(startYear, 8, 1),
    end: new Date(startYear + 1, 7, 31),
    isCurrent: offset === 0,
  };
}
/** Inverse of dayNumber(). */
export const fromDayNumber = (n: number) => {
  const d = new Date(n * DAY);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};
