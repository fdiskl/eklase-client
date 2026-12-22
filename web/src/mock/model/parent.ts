// The parent demo: three invented children at three schools, each with their own subjects and timetable.
//
// Shapes and quirks follow a real parent account (docs/API.md, section 3):
// - profileId is the parent's own id for that child, not the child's; it changes when the child changes school.
// - Without x-profile-id/x-class-id the API answers for an old, archived profile (FALLBACK), not for a current child.
import type { ProfileDef } from "./profiles";
import { subject as S, type Subject } from "./subjects";

export interface School {
  id: number;
  name: string;
  /** /non-attendance-applications: "riga" also cancels school meals, "plain" has no meals, "forbidden" answers 403 */
  applications: "riga" | "plain" | "forbidden";
}

const SCHOOL_A: School = { id: 9101, name: "Demo sākumskola „Pūcītes”", applications: "riga" };
const SCHOOL_B: School = { id: 9102, name: "Demo vidusskola „Tilts” ", applications: "plain" }; // real names can end in a space
const SCHOOL_C: School = { id: 9103, name: "Demo valsts ģimnāzija „Bāka”", applications: "forbidden" };

const MADARA: Subject[] = [
  S(81001, "Latviešu valoda", "Demoviča", "Agnese", "12", "num", 0.4, 8.4),
  S(81002, "Matemātika", "Demoviča", "Agnese", "12", "pct", 0.5, 8.9),
  S(81003, "Angļu valoda", "Paraudziņa", "Linda", "21", "mixed", 0.4, 9.1),
  S(81004, "Dabaszinības", "Demoviča", "Agnese", "12", "num", 0.35, 8.6),
  S(81005, "Sociālās zinības", "Demoviča", "Agnese", "12", "mixed", 0.3, 8.8),
  S(81006, "Mūzika", "Notiņa", "Santa", "Mūzikas klase", "num", 0.3, 9.4),
  S(81007, "Vizuālā māksla", "Otiņa", "Elga", "5", "num", 0.3, 9.2),
  S(81008, "Dizains un tehnoloģijas", "Otiņa", "Elga", "5", "mixed", 0.3, 8.7),
  S(81009, "Sports un veselība", "Stafetnieks", "Guntis", "Mazā zāle", "mixed", 0.25, 9.3),
  S(81010, "Klases stunda", "Demoviča", "Agnese", "12", "mixed", 0.05, 8.0),
];

const EMILS: Subject[] = [
  S(82001, "Latviešu valoda", "Teikumniece", "Selga", "301", "num", 0.4, 5.6),
  S(82002, "Literatūra", "Teikumniece", "Selga", "301", "num", 0.3, 6.1),
  S(82003, "Matemātika", "Saskaitnis", "Andris", "214", "num", 0.5, 4.9),
  S(82004, "Angļu valoda", "Paraugs", "Kristaps", "108", "mixed", 0.4, 7.4),
  S(82005, "Fizika", "Atsperis", "Uldis", "220", "pct", 0.4, 5.3),
  S(82006, "Ķīmija", "Kolbiņa", "Vita", "222", "num", 0.4, 5.0),
  S(82007, "Bioloģija", "Kolbiņa", "Vita", "222", "num", 0.35, 6.3),
  S(82008, "Ģeogrāfija", "Kartiņa", "Ieva", "115", "mixed", 0.3, 6.8),
  S(82009, "Latvijas vēsture", "Hronists", "Juris", "116", "num", 0.3, 6.0),
  S(82010, "Datorika", "Paraugs", "Kristaps", "Datorklase", "heavy", 0.6, 8.7),
  S(82011, "Sports un veselība", "Stadionis", "Gatis", "Sporta zāle", "mixed", 0.25, 8.9),
  S(82012, "Klases stunda", "Saskaitnis", "Andris", "214", "mixed", 0.05, 7.0),
];

const LINDA: Subject[] = [
  S(83001, "Latviešu valoda II", "Sintakse", "Ruta", "40", "num", 0.35, 8.8),
  S(83002, "Matemātika II", "Integrālis", "Valdis", "33", "heavy", 0.5, 9.2),
  S(83003, "Angļu valoda II (C1)", "Paraudze", "Elīna", "17", "pct", 0.45, 9.3),
  S(83004, "Franču valoda (B1)", "Paraudze", "Elīna", "17", "num", 0.35, 8.1),
  S(83005, "Bioloģija II", "Šūniņa", "Maija", "51", "heavy", 0.5, 9.4),
  S(83006, "Ķīmija II", "Molekuls", "Raivis", "52", "num", 0.4, 8.7),
  S(83007, "Vēsture un sociālās zinātnes II", "Hartiņa", "Solvita", "25", "num", 0.3, 8.3),
  S(83008, "Projekta darbs", "Šūniņa", "Maija", "51", "mixed", 0.1, 9.0),
  S(83009, "Sports un veselība", "Distancis", "Aigars", "Lielā zāle", "mixed", 0.2, 8.6),
  S(83010, "Klases stunda", "Hartiņa", "Solvita", "25", "mixed", 0.05, 8.0),
];

const PUPIL = {
  madara: { child: "madara", firstName: "Madara", lastName: "Demiņa", subjects: MADARA, dayLessons: [5, 6, 5, 6, 4], firstLesson: [1, 1, 1, 1, 1], sickRate: 0.08, behaviourRate: 0.45, club: "Int. Teātra pulciņš „Lāčuks” (I)", inbox: { count: 240, unreadRate: 0.94 } },
  emils: { child: "emils", firstName: "Emīls", lastName: "Demiņš", subjects: EMILS, dayLessons: [7, 7, 8, 7, 6], firstLesson: [1, 1, 1, 1, 2], sickRate: 0.03, skipRate: 0.06, inbox: { count: 19, unreadRate: 0.3 } },
  linda: { child: "linda", firstName: "Linda Marta", lastName: "Demiņa", subjects: LINDA, dayLessons: [8, 9, 6, 8, 5], firstLesson: [2, 1, 1, 1, 1], sickRate: 0.015, skipRate: 0.005, inbox: { count: 46 } },
} satisfies Record<string, Partial<ProfileDef>>;

export const PARENT_PROFILES: ProfileDef[] = [
  { ...PUPIL.madara, profileId: "920001", classId: 5201, className: "4.b", level: 4, school: SCHOOL_A, yearOffset: 0 },
  { ...PUPIL.emils, profileId: "920002", classId: 5202, className: "8.a", level: 8, school: SCHOOL_B, yearOffset: 0 },
  { ...PUPIL.linda, profileId: "920003", classId: 5203, className: "12.c", level: 12, school: SCHOOL_C, yearOffset: 0 },
  { ...PUPIL.madara, profileId: "920001", classId: 5101, className: "3.b", level: 3, school: SCHOOL_A, yearOffset: 1 },
  { ...PUPIL.emils, profileId: "920002", classId: 5102, className: "7.a", level: 7, school: SCHOOL_B, yearOffset: 1 },
  // Emīls was at his sister's school until two years ago.
  { ...PUPIL.emils, profileId: "920009", classId: 5001, className: "6.b", level: 6, school: SCHOOL_A, yearOffset: 2 },
  { ...PUPIL.emils, profileId: "920009", classId: 4901, className: "5.b", level: 5, school: SCHOOL_A, yearOffset: 3 },
];

/** What the API answers for when no profile is selected. */
export const FALLBACK = PARENT_PROFILES.find((p) => p.profileId === "920009")!;
