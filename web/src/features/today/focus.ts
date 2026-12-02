// Which school day to show.
import { DEFAULT_BELLS, type BellSchedule } from "../../lib/local";
import { hasBells, orderedLessons, runsOf, runState } from "../diary/plan";
import type { DiaryDay } from "../diary/types";

/**
 * Today until its last lesson is over, then the next school day. Without a bell schedule the common one is used
 * to guess when the day ends (no times are shown then). Lessons without bell times count as still to come.
 */
export function focusDay(today: DiaryDay | undefined, nextSchool: DiaryDay | undefined, bells: BellSchedule, now: Date): DiaryDay | undefined {
  const sched = hasBells(bells) ? bells : DEFAULT_BELLS;
  const runs = today ? runsOf(orderedLessons(today)) : [];
  return runs.some((r) => runState(sched, r, now) !== "past") ? today : nextSchool;
}
