// A link that opens one lesson in the diary: /diary?week=<Monday>&l=<date>~<number>~<subject>. The diary opens the lesson
// and drops `l` once that week has loaded.
import { isoDate, parseDate, startOfWeek } from "../../lib/format";

export function lessonLink(date: string, n: number | undefined, subject: string): string {
  const day = date.slice(0, 10);
  const monday = startOfWeek(parseDate(`${day}T00:00:00`));
  const q = new URLSearchParams();
  if (isoDate(monday) !== isoDate(startOfWeek(new Date()))) q.set("week", isoDate(monday));
  q.set("l", [day, n ?? "", subject].join("~"));
  return `/diary?${q}`;
}

export function parseLessonParam(v: string | null): { date: string; n: number | undefined; subject: string } | null {
  const m = /^(\d{4}-\d\d-\d\d)~(\d*)~(.*)$/.exec(v ?? "");
  return m && { date: m[1], n: m[2] ? Number(m[2]) : undefined, subject: m[3] };
}
