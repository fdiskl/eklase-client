// "Kas mainījies": what is different in the diary since the app last looked. Each loaded week is boiled down to a small
// snapshot on this device; when a newer copy of the same week arrives, the two are compared and the differences go in a
// log. Nothing is sent anywhere, and it only notices changes while the app is in use. Wiped with the cache on logout.
import type { DiaryDay } from "../features/diary/types";
import { isoDate, stripHtml } from "./format";
import { store } from "./store";

export type ChangeKind = "lesson" | "room" | "test" | "homework" | "grade";

export interface Change {
  id: string;
  /** When it was noticed (ms). */
  at: number;
  kind: ChangeKind;
  subject: string;
  text: string;
  /** The day (YYYY-MM-DD) and lesson it's about, to open it in the diary. */
  date: string;
  n?: number;
  gradeId?: number;
}

interface Slot {
  s: string;
  r: string;
  test?: 1;
}
interface Snapshot {
  /** When the data was fetched (ms): an older copy from the cache is never compared. */
  t: number;
  /** "YYYY-MM-DD|n" → lesson. */
  slots: Record<string, Slot>;
  /** Homework id → subject, text and the lesson it was given in. */
  tasks: Record<string, { s: string; x: string; due: string; at: string }>;
  /** Grade id → subject, value and lesson. */
  grades: Record<string, { s: string; v: string; at: string }>;
}
interface State {
  /** Whose diary this is. */
  who: string;
  weeks: Record<string, Snapshot>;
  log: Change[];
  /** The same for a parent's other children, most recent last. */
  rest?: Record<string, Pick<State, "weeks" | "log">>;
}

const EMPTY: State = { who: "", weeks: {}, log: [] };
const KEEP_DAYS = 14;
const KEEP_LOG = 60;
const KEEP_OTHERS = 5;

const state = store<State>("ek.changes", EMPTY);
export const useChanges = () => state.use().log;
export const clearChanges = () => state.set({ ...state.get(), log: [] });
/** The stored state for `who`, setting the previous one aside. */
function stateOf(who: string): State {
  const { rest = {}, ...cur } = state.get();
  if (cur.who === who) return state.get();
  const { [who]: mine, ...others } = rest;
  if (cur.who) {
    delete others[cur.who];
    others[cur.who] = { weeks: cur.weeks, log: cur.log };
  }
  return { who, weeks: mine?.weeks ?? {}, log: mine?.log ?? [], rest: Object.fromEntries(Object.entries(others).slice(-KEEP_OTHERS)) };
}
/** Another child or year is on screen: show its log from now on. */
export const openChanges = (who: string) => state.set(stateOf(who));
/** Logout or an expired session. */
export const forgetChanges = () => {
  if (state.get() !== EMPTY) state.set(EMPTY);
};

const short = (html: string | null | undefined) => {
  const x = stripHtml(html);
  return x.length > 140 ? `${x.slice(0, 139).trimEnd()}…` : x;
};
const noLesson = (name: string | null | undefined) => !name || /^[-–\s]*$/.test(name);

export function snapshot(days: DiaryDay[], t: number): Snapshot {
  const out: Snapshot = { t, slots: {}, tasks: {}, grades: {} };
  for (const d of days) {
    const date = d.date.slice(0, 10);
    for (const l of d.lessons ?? []) {
      const at = `${date}|${l.lessonNumber ?? ""}`;
      const s = l.classJournalName;
      for (const h of l.homeTasks ?? []) out.tasks[h.id] = { s, x: short(h.task?.text), due: h.lessonDate.slice(0, 10), at };
      for (const e of l.evaluations ?? []) out.grades[e.id] = { s, v: e.value, at };
      if (noLesson(s) || l.lessonNumber == null) continue;
      const test = !!l.scheduledTests?.length || (l.lessonSubjects ?? []).some((x) => x.isTest);
      const cur = out.slots[at];
      // Two groups in one period share the slot.
      const join = (a: string | undefined, b: string) => (a && b && a !== b ? `${a} / ${b}` : a || b);
      out.slots[at] = { s: join(cur?.s, s), r: join(cur?.r, (l.roomNumber ?? "").trim()), ...(test || cur?.test ? { test: 1 as const } : {}) };
    }
  }
  return out;
}

/** What changed from `a` to `b`. Lessons and homework only from `today` on: a corrected past matters to nobody. */
export function diff(a: Snapshot, b: Snapshot, today: string): Change[] {
  const out: Change[] = [];
  const add = (kind: ChangeKind, at: string, subject: string, text: string, extra: Partial<Change> = {}) => {
    const [date, n] = at.split("|");
    out.push({ id: `${b.t}-${out.length}`, at: b.t, kind, subject, text, date, ...(n ? { n: Number(n) } : {}), ...extra });
  };

  // An empty side means the timetable was only just filled in (or taken down): not news about any one lesson.
  if (Object.keys(a.slots).length && Object.keys(b.slots).length) {
    for (const at of new Set([...Object.keys(a.slots), ...Object.keys(b.slots)])) {
      if (at.slice(0, 10) < today) continue;
      const x = a.slots[at];
      const y = b.slots[at];
      if (!y) add("lesson", at, x.s, "Stunda noņemta");
      else if (!x) add("lesson", at, y.s, "Pielikta stunda");
      else if (x.s !== y.s) add("lesson", at, y.s, `Stundas maiņa, bija ${x.s}`);
      else if (x.r !== y.r && y.r) add("room", at, y.s, x.r ? `Kabinets ${y.r}, bija ${x.r}` : `Kabinets ${y.r}`);
      if (y?.test && !x?.test) add("test", at, y.s, "Ielikts pārbaudes darbs");
      else if (x?.test && y && !y.test) add("test", at, y.s, "Pārbaudes darbs noņemts");
    }
  }
  for (const [id, y] of Object.entries(b.tasks)) {
    const x = a.tasks[id];
    if (y.due < today) continue;
    if (!x) add("homework", y.at, y.s, y.x ? `Jauns mājasdarbs: ${y.x}` : "Jauns mājasdarbs");
    else if (x.x !== y.x) add("homework", y.at, y.s, `Mainīts mājasdarbs: ${y.x}`);
    else if (x.due !== y.due) add("homework", y.at, y.s, "Mainīts mājasdarba termiņš");
  }
  for (const [id, x] of Object.entries(a.tasks)) if (!b.tasks[id] && x.due >= today) add("homework", x.at, x.s, "Mājasdarbs noņemts");
  for (const [id, y] of Object.entries(b.grades)) {
    const x = a.grades[id];
    if (!x) add("grade", y.at, y.s, `Jauns ieraksts: ${y.v}`, { gradeId: Number(id) });
    else if (x.v !== y.v) add("grade", y.at, y.s, `Labots vērtējums: ${y.v}, bija ${x.v}`, { gradeId: Number(id) });
  }
  for (const [id, x] of Object.entries(a.grades)) if (!b.grades[id]) add("grade", x.at, x.s, `Dzēsts ieraksts: ${x.v}`);
  return out;
}

/** Compare freshly loaded weeks (by their Monday) with what was seen before, and remember them. */
export function recordWeeks(who: string, weeks: { monday: string; days: DiaryDay[]; t: number }[], now = new Date()) {
  const cur = stateOf(who);
  const next = { ...cur.weeks };
  const found: Change[] = [];
  let changed = false;
  for (const w of weeks) {
    const before = next[w.monday];
    if (before && before.t >= w.t) continue;
    const after = snapshot(w.days, w.t);
    if (before) found.push(...diff(before, after, isoDate(now)).map((c) => ({ ...c, id: `${w.monday}-${c.id}` })));
    next[w.monday] = after;
    changed = true;
  }
  if (!changed) return;
  const oldest = isoDate(new Date(now.getTime() - 21 * 86_400_000));
  for (const k of Object.keys(next)) if (k < oldest) delete next[k];
  const since = now.getTime() - KEEP_DAYS * 86_400_000;
  state.set({ ...cur, weeks: next, log: [...found, ...cur.log].filter((c) => c.at >= since).slice(0, KEEP_LOG) });
}
