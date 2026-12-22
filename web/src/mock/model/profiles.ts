// Student demo: two invented children, each with a current-year and a previous-year profile (for the profile / year
// switcher). The parent demo's children are in ./parent.ts.
import { role } from "../role";
import { studyYear, type Year } from "../time";
import { FALLBACK, PARENT_PROFILES, type School } from "./parent";
import { SUBJECTS, type Subject } from "./subjects";

export interface ProfileDef {
  profileId: string;
  classId: number;
  firstName: string;
  lastName: string;
  className: string;
  level: number;
  school: { id: number; name: string } & Partial<School>;
  /** 0 = current study year, 1 = the year before */
  yearOffset: number;
  /** Which child; profiles of one child share this */
  child: string;
  // The rest varies the generated data; what is left out behaves as in the student demo.
  subjects?: Subject[];
  /** Number of lessons and the first lesson's number, Mon..Fri */
  dayLessons?: number[];
  firstLesson?: number[];
  /** Chance of a sick day, of one missed lesson and of a behaviour entry */
  sickRate?: number;
  skipRate?: number;
  behaviourRate?: number;
  /** An after-school club on Wednesdays: a diary lesson without number, room and topic */
  club?: string;
  inbox?: { count: number; unreadRate?: number };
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
  /** Which block of evaluation, homework and letter ids is this profile's (0 in the student demo) */
  idBlock: number;
}

export const subjectsOf = (ctx: Ctx) => ctx.profile.subjects ?? SUBJECTS;

/** A parent keeps one profile id for a child's years at a school, so the class is part of the key there. */
export const parentCtx = (p: ProfileDef): Ctx => ({ profile: p, year: studyYear(p.yearOffset), key: `${p.profileId}-${p.classId}`, idBlock: PARENT_PROFILES.indexOf(p) + 1 });

/** Null: the headers name a profile this account doesn't have (parent demo only). */
export function ctxFor(headers: Headers): Ctx | null {
  const id = headers.get("x-profile-id");
  const cls = Number(headers.get("x-class-id"));
  const match = (p: ProfileDef) => p.profileId === id && (!cls || p.classId === cls);
  if (role() === "parent") {
    const p = id ? PARENT_PROFILES.find(match) : FALLBACK;
    return p ? parentCtx(p) : null;
  }
  const profile = PROFILES.find(match) ?? DEFAULT_PROFILE;
  return { profile, year: studyYear(profile.yearOffset), key: profile.profileId, idBlock: 0 };
}
