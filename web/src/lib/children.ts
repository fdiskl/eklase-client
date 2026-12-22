// Parent accounts. E-klase answers for one profile at a time (a child at a school), picked by the x-profile-id and
// x-class-id headers. A student needs none; for a parent without them it answers for some old, archived profile, so the
// app always has a child selected (app/ChooseChild.tsx asks when there is none).
//
// E-klase names a parent by the child: /user and /user/profiles/by-year carry the child's name with the parent's role.
import { queryOptions, useQuery, type QueryClient } from "@tanstack/react-query";
import type { ProfilesByYear, YearProfile } from "../features/profile/types";
import { ek, setProfile, type ProfileIdentity } from "./api";
import { openChanges } from "./changes";
import { queryClient, userQuery, useUser } from "./queries";
import type { User } from "./types";

export const isParentUser = (u: User | undefined) => !!u && u.personType !== "Student";

/** Is a parent signed in? Reads the loaded user, so not reactive: the role can't change without a new login. */
export const isParent = () => isParentUser(queryClient.getQueryData(userQuery.queryKey));

/** Copy that speaks to the student ("tu") and, for a parent, about the child. */
export const said = (student: string, parent: string) => (isParent() ? parent : student);

/** What things kept per child are stored under: the parent's id for the child, "" for a student. */
export const childScope = () => {
  const u = queryClient.getQueryData(userQuery.queryKey);
  return u && isParentUser(u) ? u.userPublicId : "";
};

/** Whose diary, grades and mail are on screen, and of which year. */
export const profileKey = (u: User) => `${u.userPublicId}-${u.class.id}`;

export const profilesQuery = queryOptions({
  queryKey: ["profile", "by-year"],
  queryFn: () => ek<ProfilesByYear>("/user/profiles/by-year"),
  staleTime: 10 * 60_000,
});

const nameOf = (p: { firstName: string; lastName: string }) => `${p.firstName.trim()} ${p.lastName.trim()}`.toLocaleLowerCase("lv");

/** The same child? By name as well: a child who changed schools has another profile id for the old one. */
export const isChild = (p: YearProfile, u: User) => p.identity.profileId === u.userPublicId || nameOf(p.user) === nameOf(u);

/** One entry per child and school this year; between school years, the newest year that has any. */
export function currentChildren(data: ProfilesByYear | undefined): YearProfile[] {
  const years = data?.studyYears ?? [];
  const now = years.filter((y) => y.isCurrent).flatMap((y) => y.profiles ?? []);
  return now.length ? now : (years.find((y) => y.profiles?.length)?.profiles ?? []);
}

/** The parent's children; empty for a student, who never asks. */
export function useChildren() {
  const u = useUser().data;
  const q = useQuery({ ...profilesQuery, enabled: isParentUser(u) });
  return { children: isParentUser(u) ? currentChildren(q.data) : [], refresh: () => void (Date.now() - q.dataUpdatedAt > 60_000 && q.refetch()) };
}

export const sameIdentity = (a: ProfileIdentity | null, b: ProfileIdentity) => !!a && a.profileId === b.profileId && a.classId === b.classId;

let latest = 0;

/**
 * Show another child or study year. Nothing changes until E-klase has answered for it, so a failure (thrown) leaves
 * the current one in place. `leave` runs just before the swap: move off addresses that belong to the old profile.
 */
export async function switchProfile(qc: QueryClient, identity: ProfileIdentity, leave?: () => unknown) {
  const mine = ++latest;
  const user = await ek<User>("/user", undefined, { "x-profile-id": identity.profileId, "x-class-id": String(identity.classId) });
  if (mine !== latest) return; // another one was picked meanwhile
  await leave?.();
  // A check of the old profile still on its way must not land on top of the new one.
  await qc.cancelQueries({ queryKey: userQuery.queryKey });
  if (mine !== latest) return;
  setProfile(identity);
  openChanges(profileKey(user));
  // Removed, not reset: a reset would have the page on screen ask for the old child's things in the new one's name.
  // Shell remounts the page for the new user, and that asks for everything anew.
  qc.removeQueries({ predicate: ({ queryKey: [a, b] }) => a !== "user" && !(a === "profile" && b === "by-year") });
  qc.setQueryData(userQuery.queryKey, user);
}
