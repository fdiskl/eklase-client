// Small device-local stores (localStorage) for things E-klase doesn't provide:
// - the user's own bell schedule, used instead of the automatic one (see useBells)
// - homework marked as done
// - grades already opened (no longer "new")
import { useQuery } from "@tanstack/react-query";
import { ek } from "./api";
import { childScope } from "./children";
import { store } from "./store";
export { store };

// ---- Bell schedule ----

/** Lesson number → [start, end] as "HH:MM". */
export type BellSchedule = Record<number, [string, string]>;

/** 40-min lessons with 10-min breaks; lunch takes a lesson slot (4th or 5th), not a longer break. Used when E-klase has no times. */
export const DEFAULT_BELLS: BellSchedule = {
  1: ["08:30", "09:10"],
  2: ["09:20", "10:00"],
  3: ["10:10", "10:50"],
  4: ["11:00", "11:40"],
  5: ["11:50", "12:30"],
  6: ["12:40", "13:20"],
  7: ["13:30", "14:10"],
  8: ["14:20", "15:00"],
  9: ["15:10", "15:50"],
  10: ["16:00", "16:40"],
};

/** The user's own schedule from Settings; empty = automatic. */
const bells = store<BellSchedule>("ek.bells", {});
/** A parent's: one schedule per child, whose schools ring differently. */
const childBells = store<Record<string, BellSchedule>>("ek.bellsByChild", {});
const NO_BELLS: BellSchedule = {};

export function useSavedBells(): BellSchedule {
  const own = bells.use();
  const byChild = childBells.use();
  const child = childScope();
  return child ? (byChild[child] ?? NO_BELLS) : own;
}
export function setBells(b: BellSchedule) {
  const child = childScope();
  if (child) childBells.set({ ...childBells.get(), [child]: b });
  else bells.set(b);
}

interface LessonTime {
  name?: string | null;
  from?: string | null;
  to?: string | null;
}

const hhmm = (v: string | null | undefined) => {
  const m = /(\d{1,2})[:.](\d{2})/.exec(v ?? "");
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
};

const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * /lesson-times ({name, from, to}[], typed by the school) as a schedule; null when it hasn't filled it in. Some give one
 * row to a pair of lessons ("1.-2.st", 8.45 to 10.05): each gets an equal part of it.
 */
export function parseLessonTimes(list: LessonTime[] | null | undefined): BellSchedule | null {
  const out: BellSchedule = {};
  (list ?? []).forEach((t, i) => {
    const from = hhmm(t.from);
    const to = hhmm(t.to);
    if (!from || !to || from >= to) return;
    const name = t.name ?? "";
    const n = Number(/\d+/.exec(name)?.[0] ?? i + 1);
    const pair = /^\s*(\d{1,2})\D{0,3}[-–]\s*(\d{1,2})(?!\d*[:.]\d)/.exec(name);
    const count = pair ? Number(pair[2]) - n + 1 : 1;
    if (count < 2 || count > 4) return void (out[n] = [from, to]);
    const part = (toMin(to) - toMin(from)) / count;
    for (let k = 0; k < count; k++) out[n + k] = [fromMin(Math.round(toMin(from) + k * part)), fromMin(Math.round(toMin(from) + (k + 1) * part))];
  });
  return Object.keys(out).length ? out : null;
}

/** The school's bell times from E-klase (null when it has none). Optional data: an error counts as none. */
const useSchoolBells = () =>
  useQuery({
    queryKey: ["lesson-times"],
    queryFn: () => ek<LessonTime[] | null>("/lesson-times"),
    select: parseLessonTimes,
    staleTime: 24 * 60 * 60_000,
    retry: false,
  }).data ?? null;

export type BellSource = "custom" | "eklase" | "default";

/** Where the schedule in use comes from: the user's own, E-klase's, or the common one. */
export function useBellSource(): { bells: BellSchedule; source: BellSource; auto: BellSchedule } {
  const saved = useSavedBells();
  const school = useSchoolBells();
  const auto = school ?? DEFAULT_BELLS;
  if (Object.keys(saved).length) return { bells: saved, source: "custom", auto };
  return { bells: auto, source: school ? "eklase" : "default", auto };
}

/** The bell schedule in use. Always set: the user's own, else E-klase's, else the common one. */
export const useBells = () => useBellSource().bells;

/**
 * Schedules saved untouched from the old preset button (including a version that left 30 minutes before the 5th
 * lesson) go back to automatic, so E-klase's times apply when the school has them.
 */
const OLD_PRESET_FROM_5 = ["12:10", "13:00", "13:50", "14:40", "15:30", "16:20"];
{
  const b = bells.get();
  const same = (n: number) => b[n]?.join() === DEFAULT_BELLS[n].join();
  const keys = Object.keys(b).map(Number);
  const isDefault = keys.length === 10 && keys.every(same);
  const isOld = OLD_PRESET_FROM_5.every((t, i) => b[5 + i]?.[0] === t) && [1, 2, 3, 4].every(same);
  if (isDefault || isOld) bells.set({});
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** "08:30–09:10" for a lesson number, or null if the schedule isn't set. */
export function lessonTimeLabel(b: BellSchedule, n: number): string | null {
  const t = b[n];
  return t ? `${t[0]}–${t[1]}` : null;
}

/** Where `now` falls in the schedule: the current lesson (or break before `next`). Null when no schedule. */
export function lessonNow(b: BellSchedule, now = new Date()): { current: number | null; next: number | null; minutesLeft: number | null } | null {
  const nums = Object.keys(b).map(Number).sort((a, c) => a - c);
  if (!nums.length) return null;
  const m = now.getHours() * 60 + now.getMinutes();
  for (const n of nums) {
    const [s, e] = b[n].map(toMin);
    if (m >= s && m < e) return { current: n, next: nums.find((x) => x > n) ?? null, minutesLeft: e - m };
    if (m < s) return { current: null, next: n, minutesLeft: s - m };
  }
  return { current: null, next: null, minutesLeft: null };
}

// ---- Homework done ----

const done = store<Record<string, true>>("ek.homeworkDone", {});

/** Stable id for a homework item (prefer the API id). Per child for a parent: twins in one class share homework. */
export const homeworkKey = (id: number | string) => (childScope() ? `${childScope()}:${id}` : String(id));

export function useHomeworkDone() {
  const map = done.use();
  return {
    isDone: (id: number | string) => !!map[homeworkKey(id)],
    toggle(id: number | string) {
      const k = homeworkKey(id);
      const next = { ...done.get() };
      if (next[k]) delete next[k];
      else next[k] = true;
      done.set(next);
    },
  };
}

// ---- Grades seen ----

const seenGrades = store<number[]>("ek.gradesSeen", []);
const SEEN_KEEP = 300;

/** Grades opened on this device: E-klase's `isNew` isn't cleared by viewing one, so "new" is dropped here instead. */
export function useGradesSeen() {
  const list = seenGrades.use();
  return {
    isSeen: (id: number) => list.includes(id),
    markSeen(id: number) {
      const cur = seenGrades.get();
      if (cur.includes(id)) return;
      seenGrades.set([...cur, id].slice(-SEEN_KEEP));
    },
  };
}
