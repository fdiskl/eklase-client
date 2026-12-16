// Grade weights. E-klase sends a grade's weight ("15,00%": its share of the subject's final grade) only in
// GET /evaluations/{id}; lists just say `isWeighted`. So each weighted grade's details are fetched once and kept:
// the same cache entry the grade sheet uses, held for a day because a weight practically never changes.
import { useQueries, useQuery } from "@tanstack/react-query";
import { num } from "./format";
import { evaluationQuery } from "./queries";

interface WithWeight {
  evaluation: { evaluationWeight?: string | null };
}

/** "15,00%" → 15; missing or 0 → null. */
export const parseWeight = (w: string | null | undefined) => {
  const n = num(w);
  return n != null && n > 0 ? n : null;
};

const weightQuery = (id: number | null | undefined) => ({
  ...evaluationQuery<WithWeight>(id),
  staleTime: 24 * 60 * 60_000,
  select: (d: WithWeight | null) => parseWeight(d?.evaluation.evaluationWeight),
});

/** One grade's weight in percent. undefined while loading or when the grade isn't weighted; null = no weight given. */
export function useWeight(id: number | null | undefined, weighted: boolean | undefined) {
  return useQuery({ ...weightQuery(id), enabled: id != null && !!weighted }).data;
}

/** Weights of many grades: id → percent, for those loaded so far. `pending` until every weighted one has answered. */
export function useWeights(grades: { id: number; isWeighted: boolean }[]) {
  const ids = grades.filter((g) => g.isWeighted).map((g) => g.id);
  return useQueries({
    queries: ids.map((id) => weightQuery(id)),
    combine: (rs) => {
      const map = new Map<number, number>();
      rs.forEach((r, i) => r.data != null && map.set(ids[i], r.data));
      return { map, pending: rs.some((r) => r.isPending), error: rs.some((r) => r.isError) };
    },
  });
}

/** "15%" / "7,5%" */
export const fmtWeight = (w: number) => `${String(Math.round(w * 10) / 10).replace(".", ",")}%`;
