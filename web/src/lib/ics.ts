// Calendar text (.ics, RFC 5545), for files made in the browser and for the feed the server answers (functions/api/calendar),
// so nothing here may touch the DOM. Times are Latvian. The same event always gets the same UID, so importing again updates
// it in calendars that support that.

export interface CalEvent {
  /** Stable identity, any text. */
  key: string;
  title: string;
  /** YYYY-MM-DD (a longer ISO date is fine). */
  date: string;
  /** ["08:30", "09:10"]; without it the event takes the whole day. */
  times?: [string, string] | null;
  location?: string;
  notes?: string;
  /** Remind this many hours before. A whole-day event counts whole days and reminds at 18:00. */
  remind?: number;
}

export const ZONE = "Europe/Riga";
const VTIMEZONE = [
  "BEGIN:VTIMEZONE", `TZID:${ZONE}`,
  "BEGIN:DAYLIGHT", "TZNAME:EEST", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0300", "DTSTART:19700329T030000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
  "BEGIN:STANDARD", "TZNAME:EET", "TZOFFSETFROM:+0300", "TZOFFSETTO:+0200", "DTSTART:19701025T040000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD",
  "END:VTIMEZONE",
];

const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n|\r/g, "\\n");
const compact = (iso: string) => iso.slice(0, 10).replaceAll("-", "");
/** The day after, as YYYY-MM-DD. */
export const nextDay = (iso: string) => new Date(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** [start, end) the way both .ics and Google's links write it: 20261230T083000, or 20261230 for a whole day. */
export function span(e: Pick<CalEvent, "date" | "times">): [string, string] {
  if (!e.times) return [compact(e.date), compact(nextDay(e.date))];
  const at = (hhmm: string) => `${compact(e.date)}T${hhmm.replace(":", "")}00`;
  return [at(e.times[0]), at(e.times[1])];
}

/** Lines hold at most 75 bytes; longer ones go on after a line break and a space. */
function fold(line: string): string {
  const enc = new TextEncoder();
  let out = "";
  let used = 0;
  for (const c of line) {
    const n = enc.encode(c).length;
    if (used + n > 74) {
      out += "\r\n ";
      used = 1;
    }
    out += c;
    used += n;
  }
  return out;
}

const uid = (key: string) => `${[...new TextEncoder().encode(key)].map((b) => b.toString(16).padStart(2, "0")).join("")}@noteklase`;

/** `name` makes it a calendar to subscribe to: its name, and a request to look for changes every few hours. */
export function toIcs(events: CalEvent[], now = new Date(), name?: string): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Noteklase//LV", "CALSCALE:GREGORIAN"];
  if (name) lines.push("METHOD:PUBLISH", `X-WR-CALNAME:${esc(name)}`, `X-WR-TIMEZONE:${ZONE}`, "REFRESH-INTERVAL;VALUE=DURATION:PT4H", "X-PUBLISHED-TTL:PT4H");
  lines.push(...VTIMEZONE);
  for (const e of events) {
    const [start, end] = span(e);
    lines.push("BEGIN:VEVENT", `UID:${uid(e.key)}`, `DTSTAMP:${stamp}`);
    if (e.times) lines.push(`DTSTART;TZID=${ZONE}:${start}`, `DTEND;TZID=${ZONE}:${end}`);
    else lines.push(`DTSTART;VALUE=DATE:${start}`, `DTEND;VALUE=DATE:${end}`, "TRANSP:TRANSPARENT");
    lines.push(`SUMMARY:${esc(e.title)}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.notes) lines.push(`DESCRIPTION:${esc(e.notes)}`);
    // A whole day starts at midnight: "a day before" is 18:00 the evening before, six hours ahead of it.
    const hours = e.remind && !e.times ? Math.max(1, Math.round(e.remind / 24)) * 24 - 18 : e.remind;
    if (hours) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-PT${hours}H`, "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
