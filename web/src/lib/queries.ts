import { QueryClient, useQuery } from "@tanstack/react-query";
import { AuthError, ek } from "./api";
import type { User } from "./types";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 30 * 60_000,
      refetchOnWindowFocus: true,
      retry: (count, err) => !(err instanceof AuthError) && count < 1,
    },
  },
});

/** The logged-in user (for the selected profile/year). Used by the shell for auth state. */
export const useUser = () => useQuery({ queryKey: ["user"], queryFn: () => ek<User>("/user"), staleTime: 5 * 60_000 });
