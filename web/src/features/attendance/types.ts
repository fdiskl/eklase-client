// Types for the attendance feature. Shapes from explore/samples/non_attendances_statistics.json,
// absence_excuses.json and study_year_periods.json.
import type { DatePeriod } from "../../lib/types";

export type DisciplineType = "MandatoryContent" | "InterestEducation" | "OptionalLesson" | "ExtendedDay";

export interface NonAttendance {
  id: number;
  disciplineName: string;
  disciplineType: DisciplineType | string;
  /** Mark shown in the journal, e.g. "n". */
  value: string;
  /** "s" = sickness, "c" = other reason. */
  type: "s" | "c" | string | null;
}

export interface NonAttendanceDay {
  date: string;
  nonAttendances: NonAttendance[] | null;
}

/** GET /non-attendances/statistics?datePeriodModel.from=&datePeriodModel.to= */
export interface AttendanceStats {
  justified: NonAttendanceDay[] | null;
  nonJustified: NonAttendanceDay[] | null;
  disciplineTypes: {
    type: DisciplineType | string;
    attendableLessonsCount: number;
    total: number;
    justifiedCount: number;
    sicknessCount: number;
    otherCount: number;
    nonJustifiedCount: number;
  }[] | null;
}

/** GET /absence-excuses?datePeriodModel.from=&datePeriodModel.to= */
export interface AbsenceExcuse {
  period: DatePeriod;
  type: "Unjustified" | "Sickness" | "Other" | string;
  notes: string | null;
  timeCreated: string;
  authorUserId: number;
  authorName: string;
}

/** GET /study-year-periods */
export interface StudyPeriod {
  name: string;
  datePeriod: DatePeriod;
  typeCode: "ptid_Semester" | "ptid_Year" | "ptid_Month" | string;
}

/** One missed lesson, flattened for the UI. */
export interface Absence {
  id: number;
  date: string;
  subject: string;
  value: string;
  reason: "sickness" | "other" | "unjustified";
}
