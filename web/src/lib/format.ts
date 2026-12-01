// Formatting helpers for E-klase data (Latvian locale, decimal commas, zone-less dates, HTML text).

/** Parse "8,22" / "80,61%" / 8.22 / {value} into a number, or null. */
export function num(v: unknown): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "object" && "value" in (v as object)) return num((v as { value: unknown }).value);
  const n = parseFloat(String(v).replace("%", "").replace(",", ".").trim());
  return Number.isFinite(n) ? n : null;
}

/** Format a number the Latvian way: 8.2 -> "8,2". */
export const fmtNum = (n: number, digits = 1) =>
  n.toLocaleString("lv-LV", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Parse an API date. Zone-less strings are local Latvian time, which is what `new Date()` does. */
export const parseDate = (s: string) => new Date(s);

/** Local YYYY-MM-DD for query strings. */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
export function addDays(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
/** Monday of the week containing d. */
export function startOfWeek(d: Date) {
  return addDays(startOfDay(d), -((d.getDay() + 6) % 7));
}
export function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("lv-LV", o);
const F = {
  weekday: fmt({ weekday: "long" }),
  weekdayShort: fmt({ weekday: "short" }),
  dayMonth: fmt({ day: "numeric", month: "long" }),
  dayMonthShort: fmt({ day: "numeric", month: "short" }),
  full: fmt({ weekday: "long", day: "numeric", month: "long" }),
  time: fmt({ hour: "2-digit", minute: "2-digit" }),
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const d = (x: Date | string) => (typeof x === "string" ? parseDate(x) : x);

const low = (s: string) => s.toLocaleLowerCase("lv-LV");
const WEEKDAY_2 = ["Sv", "Pr", "Ot", "Tr", "Ce", "Pk", "Se"];

/** "pirmdiena" (always lowercase, safe mid-sentence) */
export const weekday = (x: Date | string) => low(F.weekday.format(d(x)));
/** "Pr", "Ot", "Tr", "Ce", "Pk", "Se", "Sv" — the abbreviations used in Latvian school diaries. */
export const weekdayShort = (x: Date | string) => WEEKDAY_2[d(x).getDay()];
/** "30. novembris" */
export const dayMonth = (x: Date | string) => low(F.dayMonth.format(d(x)));
/** "30. nov." */
export const dayMonthShort = (x: Date | string) => low(F.dayMonthShort.format(d(x)));
/** "Pirmdiena, 30. novembris" */
export const fullDate = (x: Date | string) => cap(low(F.full.format(d(x))));
/** "16:43" */
export const time = (x: Date | string) => F.time.format(d(x));

/** "šodien" / "rīt" / "vakar" / "pirmdien, 30. nov." */
export function relativeDay(x: Date | string, now = new Date()): string {
  const diff = Math.round((startOfDay(d(x)).getTime() - startOfDay(now).getTime()) / 86_400_000);
  if (diff === 0) return "šodien";
  if (diff === 1) return "rīt";
  if (diff === -1) return "vakar";
  if (diff === 2) return "parīt";
  return `${weekday(x)}, ${dayMonthShort(x)}`;
}

/** Plain text from an HTML snippet (for previews). */
export function stripHtml(html: string | null | undefined): string {
  if (!html) return "";
  // Separate block elements and line breaks so paragraphs don't run together ("ogļūdeņražiSasniedzamais").
  const spaced = html.replace(/<br\s*\/?>/gi, " ").replace(/<\/(p|div|li|h[1-6]|tr|td|th|blockquote)>/gi, "$& ");
  const doc = new DOMParser().parseFromString(spaced, "text/html");
  return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
}

/** "13 KB" */
export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${fmtNum(bytes / 1024 / 1024)} MB`;
}

/** Latvian plural: plural(3, "atzīme", "atzīmes") -> "3 atzīmes". Numbers ending in 1 (not 11) take singular. */
export function plural(n: number, one: string, many: string) {
  return `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : many}`;
}
