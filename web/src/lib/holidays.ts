// School holidays in Latvia. 2026/27: Ministru kabineta noteikumi Nr. 768 (likumi.lv/ta/id/365210). 2027/28: dates the
// ministry approved in December 2026 (lvportals.lv). Add the next year when it's published. Schools with their own
// calendar may differ, so the app says these are the official ones.
import { addDays, isoDate, parseDate } from "./format";

export interface Holiday {
  name: string;
  /** First and last day off, YYYY-MM-DD. */
  from: string;
  to: string;
}

const COMMON: Holiday[] = [
  { name: "Rudens brīvdienas", from: "2026-10-19", to: "2026-10-23" },
  { name: "Ziemas brīvdienas", from: "2026-12-21", to: "2027-01-01" },
  { name: "Pavasara brīvdienas", from: "2027-03-08", to: "2027-03-12" },
  { name: "Rudens brīvdienas", from: "2027-10-18", to: "2027-10-22" },
  { name: "Ziemas brīvdienas", from: "2027-12-20", to: "2027-12-31" },
  { name: "Pavasara brīvdienas", from: "2028-03-13", to: "2028-03-17" },
];

/** Last school day by the year it falls in: most grades, the 9th and the 12th. */
const YEAR_ENDS: Record<number, { rest: string; 9: string; 12: string }> = {
  2027: { rest: "2027-05-31", 9: "2027-06-11", 12: "2027-06-18" },
  2028: { rest: "2028-05-31", 9: "2028-06-09", 12: "2028-06-16" },
};

/** Holidays not over yet, soonest first. `level` is the grade (1–12) in the school year `now` is in. */
export function holidaysAhead(now: Date, level?: number): Holiday[] {
  const today = isoDate(now);
  // The grade changes in September: next year's summer depends on next year's grade.
  const thisEnd = now.getMonth() >= 8 ? now.getFullYear() + 1 : now.getFullYear();
  const summers = Object.entries(YEAR_ENDS).map(([y, ends]): Holiday => {
    const grade = level ? level + Number(y) - thisEnd : 0;
    const last = grade === 9 || grade === 12 ? ends[grade] : ends.rest;
    return { name: "Vasaras brīvdienas", from: isoDate(addDays(parseDate(`${last}T00:00:00`), 1)), to: `${y}-08-31` };
  });
  return [...COMMON, ...summers].filter((h) => h.to >= today).sort((a, b) => a.from.localeCompare(b.from));
}
