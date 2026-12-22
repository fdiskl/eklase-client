// Calendar files (.ics, RFC 5545). Times are "floating" (no zone): the calendar takes them as local time, as E-klase means
// them. The same event always gets the same UID, so importing again updates it in calendars that support that.
import { saveBlob } from "./api";
import { addDays, isoDate, parseDate } from "./format";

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
  /** Remind this many hours before. */
  remind?: number;
}

const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
const day = (iso: string) => iso.slice(0, 10).replaceAll("-", "");
const clock = (hhmm: string) => `T${hhmm.replace(":", "")}00`;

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

export function toIcs(events: CalEvent[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Noteklase//LV", "CALSCALE:GREGORIAN"];
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${uid(e.key)}`, `DTSTAMP:${stamp}`);
    if (e.times) lines.push(`DTSTART:${day(e.date)}${clock(e.times[0])}`, `DTEND:${day(e.date)}${clock(e.times[1])}`);
    else lines.push(`DTSTART;VALUE=DATE:${day(e.date)}`, `DTEND;VALUE=DATE:${day(isoDate(addDays(parseDate(`${e.date.slice(0, 10)}T00:00:00`), 1)))}`, "TRANSP:TRANSPARENT");
    lines.push(`SUMMARY:${esc(e.title)}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.notes) lines.push(`DESCRIPTION:${esc(e.notes)}`);
    if (e.remind) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-PT${e.remind}H`, "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

export const saveIcs = (events: CalEvent[], name: string) => saveBlob(new Blob([toIcs(events)], { type: "text/calendar;charset=utf-8" }), name);
