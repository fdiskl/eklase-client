// The average the student aims for in each subject, by discipline id (a parent's are per child, who may share one).
// Follows the account.
import { plural } from "../../lib/format";
import { childScope } from "../../lib/children";
import { store } from "../../lib/store";
import { bestNeeded, isReached, likelyWeight, lowestNeeded, type Item } from "./stats";

const goals = store<Record<string, number>>("ek.goals", {}, { sync: true });
const keyOf = (disciplineId: number | string) => (childScope() ? `${childScope()}:${disciplineId}` : String(disciplineId));
export const useGoal = (disciplineId: number | string | null | undefined): number | undefined => {
  const all = goals.use();
  return disciplineId == null ? undefined : all[keyOf(disciplineId)];
};

export function setGoal(disciplineId: number | string, goal: number | null) {
  const next = { ...goals.get() };
  if (goal == null) delete next[keyOf(disciplineId)];
  else next[keyOf(disciplineId)] = goal;
  goals.set(next);
}

/** What the next work must be to reach (or keep) the goal, in a few words. The next work is taken to have the usual weight. */
export function goalNote(items: Item[], goal: number): string {
  const w = likelyWeight(items) ?? 1;
  const reached = isReached(items, goal);
  const next = lowestNeeded(items, goal, 1, "numeric", w);
  if (reached) return next == null || next <= 1 ? "sasniegts" : `sasniegts, lai noturētu, vajag ${next}`;
  if (next != null) return `nākamajā darbā vajag ${next}`;
  const k = bestNeeded(items, goal, "numeric", w);
  return k == null ? "vairs nav sasniedzams" : `vajag ${plural(k, "darbu", "darbus")} ar 10`;
}
