// Which lesson and which day matter right now.
import { DEFAULT_BELLS, type BellSchedule } from "../../lib/local";
import { hasBells, lessonState, orderedLessons, runsOf, runState } from "../diary/plan";
import type { DiaryDay, Lesson } from "../diary/types";

export type Focus =
  /** A lesson is on now (only known with a bell schedule). `lesson` is the one on now, `run` its double period. */
  | { kind: "now"; day: DiaryDay; lesson: Lesson; run: Lesson[] }
  /** The next lesson today. */
  | { kind: "next"; day: DiaryDay; run: Lesson[]; first: boolean }
  /** School's over today (or no school today): the next school day. */
  | { kind: "later"; day: DiaryDay; run: Lesson[] }
  | { kind: "none" };

/**
 * What the student needs now. With a bell schedule it's exact; without one the common schedule is used
 * only to guess when the school day is over (no times are shown then).
 */
export function focusOf(today: DiaryDay | undefined, nextSchool: DiaryDay | undefined, bells: BellSchedule, now: Date): Focus {
  const timed = hasBells(bells);
  const sched = timed ? bells : DEFAULT_BELLS;
  const runs = today ? runsOf(orderedLessons(today)) : [];
  if (today && runs.length) {
    const states = runs.map((r) => runState(sched, r, now));
    const cur = timed ? states.indexOf("current") : -1;
    if (cur >= 0) {
      const run = runs[cur];
      return { kind: "now", day: today, lesson: run.find((l) => lessonState(bells, l.lessonNumber, now) !== "past") ?? run[0], run };
    }
    // Lessons without bell times count as still to come.
    const nxt = states.findIndex((st) => st === "upcoming" || st === null || (!timed && st === "current"));
    if (nxt >= 0) return { kind: "next", day: today, run: runs[nxt], first: nxt === 0 };
  }
  const run = nextSchool && runsOf(orderedLessons(nextSchool))[0];
  return nextSchool && run ? { kind: "later", day: nextSchool, run } : { kind: "none" };
}
