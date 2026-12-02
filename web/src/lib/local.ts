// Small device-local stores (localStorage) for things E-klase doesn't provide:
// - bell schedule (lesson start/end times) — /lesson-times is empty for most schools
// - homework marked as done
import { useSyncExternalStore } from "react";

function store<T>(key: string, initial: T) {
  let value: T = (() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  })();
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      localStorage.setItem(key, JSON.stringify(next));
      listeners.forEach((l) => l());
    },
    use: () =>
      useSyncExternalStore(
        (l) => (listeners.add(l), () => listeners.delete(l)),
        () => value,
      ),
  };
}

// ---- Bell schedule ----

/** Lesson number → [start, end] as "HH:MM". */
export type BellSchedule = Record<number, [string, string]>;

/** 40-min lessons with 10-min breaks; lunch takes a lesson slot (4th or 5th), not a longer break. Offered as a starting point in Profile. */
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

export const bells = store<BellSchedule>("ek.bells", {});
export const useBells = bells.use;

/** The preset used to leave 30 minutes before the 5th lesson. Devices that saved it untouched get the corrected times. */
const OLD_PRESET_FROM_5 = ["12:10", "13:00", "13:50", "14:40", "15:30", "16:20"];
if (OLD_PRESET_FROM_5.every((t, i) => bells.get()[5 + i]?.[0] === t) && [1, 2, 3, 4].every((n) => bells.get()[n]?.join() === DEFAULT_BELLS[n].join())) bells.set(DEFAULT_BELLS);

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

/** Stable id for a homework item (prefer the API id). */
export const homeworkKey = (id: number | string) => String(id);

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
