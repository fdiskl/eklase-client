// Mail-specific text helpers: names, dates, quoted history and body links.
import { dayMonthShort, parseDate, sameDay, startOfDay, stripHtml, time, weekdayShort } from "../../lib/format";
import type { MailMessage, Recipient } from "./types";

export const MY_EKLASE = "https://my.e-klase.lv";
export const FAMILY_EKLASE = "https://family.e-klase.lv";

/** "Kozinda Maksims (skolēns), 11.a" -> { name: "Kozinda Maksims", role: "skolēns, 11.a" } */
export function person(raw: string | undefined | null): { name: string; role?: string } {
  const s = (raw ?? "").trim();
  const m = /^(.*?)\s*\(([^)]+)\)\s*(?:,\s*(.+))?$/.exec(s);
  if (!m || !m[1]) return { name: s };
  return { name: m[1], role: m[3] ? `${m[2]}, ${m[3]}` : m[2] };
}

export const isSystem = (m: MailMessage) => m.authorUserId === 0;
export const isUnread = (m: MailMessage) => m.status === "unread";

/** Recipients known without an extra request (sent messages carry them inline, drafts as JSON). */
export function inlineRecipients(m: MailMessage): Recipient[] {
  if (m.draft) {
    try {
      const r = JSON.parse(m.draft.recipients) as Recipient[];
      return Array.isArray(r) ? r : [];
    } catch {
      return [];
    }
  }
  return m.recipientsData?.recipients ?? [];
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Who a message is from, for display. */
export const sender = (m: MailMessage) => (isSystem(m) ? { name: "E-klase", role: "sistēmas ziņojums" } : person(m.authorName));

export const subjectOf = (m: MailMessage) => m.subject?.trim() || "Bez tēmas";

/** Compact list date: "15:55" today, "vakar", "Pr" this week, "30. nov." this year, "30.11.2025" before. */
export function listDate(s: string, now = new Date()): string {
  const d = parseDate(s);
  if (sameDay(d, now)) return time(d);
  const days = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / 86_400_000);
  if (days === 1) return "vakar";
  if (days > 1 && days < 7) return weekdayShort(d);
  if (d.getFullYear() === now.getFullYear()) return dayMonthShort(d);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** Full date for the message header: "pirmdiena, 30. novembris, 15:55" (+ year if not this year). */
export function longDate(s: string, now = new Date()): string {
  const d = parseDate(s);
  const opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" };
  if (d.getFullYear() !== now.getFullYear()) opts.year = "numeric";
  const date = new Intl.DateTimeFormat("lv-LV", opts).format(d);
  return `${date.charAt(0).toUpperCase()}${date.slice(1)}, ${time(d)}`;
}

/** Replies carry the earlier conversation after a line of underscores. Split it off. */
export function splitQuote(html: string | null | undefined): { main: string; quoted: string | null } {
  const body = html ?? "";
  const i = body.search(/_{10,}/);
  if (i < 0) return { main: body, quoted: null };
  const main = body.slice(0, i);
  const quoted = body.slice(i).replace(/^_+/, "");
  // A body that is only a quote (e.g. a forward without text) is shown in full.
  if (!stripHtml(main)) return { main: body, quoted: null };
  return { main, quoted };
}

/** One-line plain preview of the message's own text (without quoted history). */
export const preview = (m: MailMessage) =>
  stripHtml(splitQuote(m.body).main.replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, " $&"));

const URL_RE = /\bhttps?:\/\/[^\s<>"]+[^\s<>".,;:!?)]/g;

/**
 * Make body links work outside E-klase:
 * - `/Attachment/Get/<guid>` → downloaded through the API (data-ek-attachment)
 * - `/Family/ReportPupilMarks/Get` → the app's grades page (data-ek-route)
 * - `/Family/PupilMarksFinal?parameters=` → final grades PDF through the API (data-ek-final)
 * - home-task links and `app-link/…` → family.e-klase.lv
 * - any other relative link → absolute on my.e-klase.lv
 * Bare URLs in text become links.
 */
export function rewriteBody(html: string): string {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");

  Array.from(doc.querySelectorAll("a")).forEach((a) => {
    const href = (a.getAttribute("href") ?? "").trim();
    if (a.classList.contains("open-mail-ht-answer")) {
      a.setAttribute("href", FAMILY_EKLASE);
      return;
    }
    if (!href || href === "#") {
      a.removeAttribute("href");
      return;
    }
    let path: string | null = null;
    if (href.startsWith("/")) path = href;
    else if (/^https?:\/\/(my|family)\.e-klase\.lv\//i.test(href)) path = href.replace(/^https?:\/\/[^/]+/i, "");

    if (path) {
      const att = /^\/Attachment\/Get\/([0-9a-f-]{36})/i.exec(path);
      const fin = /^\/Family\/PupilMarksFinal\?(?:.*&)?parameters=([^&#]+)/i.exec(path);
      if (att) a.setAttribute("data-ek-attachment", att[1]);
      else if (/^\/Family\/ReportPupilMarks\b/i.test(path)) {
        a.setAttribute("data-ek-route", "/grades");
        a.setAttribute("href", "/grades");
        return;
      } else if (fin) a.setAttribute("data-ek-final", decodeURIComponent(fin[1]));
      if (href.startsWith("/")) a.setAttribute("href", MY_EKLASE + href);
    } else if (/^app-link\//i.test(href)) {
      a.setAttribute("href", `${FAMILY_EKLASE}/${href.replace(/^app-link\//i, "")}`);
    } else if (/^www\./i.test(href)) {
      a.setAttribute("href", `https://${href}`);
    }
  });

  // Linkify bare URLs in text nodes that aren't already inside a link.
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!(n.parentElement?.closest("a")) && URL_RE.test(n.nodeValue ?? "")) texts.push(n as Text);
    URL_RE.lastIndex = 0;
  }
  for (const t of texts) {
    const frag = doc.createDocumentFragment();
    const v = t.nodeValue ?? "";
    let last = 0;
    v.replace(URL_RE, (url, idx: number) => {
      frag.append(v.slice(last, idx));
      const a = doc.createElement("a");
      a.href = url;
      a.textContent = url;
      frag.append(a);
      last = idx + url.length;
      return url;
    });
    frag.append(v.slice(last));
    t.replaceWith(frag);
  }
  // Drop trailing blank paragraphs and line breaks (signatures often end with several).
  const blank = (el: Element) => el.tagName === "BR" || (!el.matches("img,iframe,table,video") && !el.querySelector("img,iframe,table,video") && !(el.textContent ?? "").replace(/[\s\u00a0]/g, ""));
  for (let last = doc.body.lastElementChild; last && blank(last); last = doc.body.lastElementChild) {
    last.remove();
  }
  return doc.body.innerHTML;
}
