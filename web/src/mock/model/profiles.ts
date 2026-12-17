// Two invented children, each with a current-year and a previous-year profile (for the profile / year switcher).
import { studyYear, type Year } from "../time";

export interface ProfileDef {
  profileId: string;
  classId: number;
  firstName: string;
  lastName: string;
  className: string;
  level: number;
  school: { id: number; name: string };
  /** 0 = current study year, 1 = the year before */
  yearOffset: number;
  /** Which child; profiles of one child share this */
  child: "a" | "b";
}

const SCHOOL_A = { id: 9001, name: "Demo ģimnāzija „Ozolkalns”" };
const SCHOOL_B = { id: 9002, name: "Demo pamatskola „Saulstari”" };

export const PROFILES: ProfileDef[] = [
  { profileId: "910001", classId: 5101, firstName: "Elīza", lastName: "Priedniece", className: "10.b", level: 10, school: SCHOOL_A, yearOffset: 0, child: "a" },
  { profileId: "910002", classId: 5102, firstName: "Ričards", lastName: "Zemnieks", className: "6.a", level: 6, school: SCHOOL_B, yearOffset: 0, child: "b" },
  { profileId: "910003", classId: 5003, firstName: "Elīza", lastName: "Priedniece", className: "9.b", level: 9, school: SCHOOL_A, yearOffset: 1, child: "a" },
  { profileId: "910004", classId: 5004, firstName: "Ričards", lastName: "Zemnieks", className: "5.a", level: 5, school: SCHOOL_B, yearOffset: 1, child: "b" },
];

export const DEFAULT_PROFILE = PROFILES[0];

export interface Ctx {
  profile: ProfileDef;
  year: Year;
  /** Seed key for everything generated for this profile */
  key: string;
}

export function ctxFor(headers: Headers): Ctx {
  const id = headers.get("x-profile-id");
  const cls = Number(headers.get("x-class-id"));
  const profile = PROFILES.find((p) => p.profileId === id && (!cls || p.classId === cls)) ?? DEFAULT_PROFILE;
  return { profile, year: studyYear(profile.yearOffset), key: profile.profileId };
}
