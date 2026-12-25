import { QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { AuthError, ek, hintSubscription } from "./api";
import { MAX_AGE } from "./persist";
import type { DatePeriod, User } from "./types";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      // As long as the stored cache, or restored entries would be dropped straight away.
      gcTime: MAX_AGE,
      refetchOnWindowFocus: true,
      retry: (count, err) => !(err instanceof AuthError) && count < 1,
    },
  },
});

// Queries several features share. One cache entry per endpoint, so whichever page asks first fills it for the rest
// (and the preloader can fill it before any of them asks).

export const userQuery = queryOptions({
  queryKey: ["user"],
  queryFn: async () => {
    const user = await ek<User>("/user");
    hintSubscription(!!user.premiumSubscription?.isActive);
    return user;
  },
  staleTime: 5 * 60_000,
});

/** The logged-in user (for the selected profile/year). Used by the shell for auth state. */
export const useUser = () => useQuery(userQuery);

export interface StudyPeriod {
  name: string;
  datePeriod: DatePeriod;
  typeCode: "ptid_Semester" | "ptid_Year" | "ptid_Month" | string;
}

/** GET /study-year-periods: months, terms and the year. Raw; each feature picks what it needs with `select`. */
export const periodsQuery = queryOptions({
  queryKey: ["study-year-periods"],
  queryFn: () => ek<StudyPeriod[] | null>("/study-year-periods"),
  staleTime: 60 * 60_000,
});

/** GET /evaluations/{id}. Typed by the caller (features declare only the fields they read). */
export const evaluationQuery = <T,>(id: number | null | undefined) =>
  queryOptions({
    queryKey: ["evaluation", id],
    queryFn: () => ek<T>(`/evaluations/${id}`),
    enabled: id != null,
    // A grade's details hardly change; keep what hover-prefetch fetched.
    staleTime: 5 * 60_000,
  });
