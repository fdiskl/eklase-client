// Types for the tests feature. Shapes taken from real responses (explore/samples/*.json).
import type { DatePeriod, RichText } from "../../lib/types";

export interface Modification {
  authorName: string;
  timeModified: string;
}

/** GET /test-schedules — upcoming tests, one entry per day. */
export interface ScheduleDay {
  date: string;
  scheduledTests: ScheduledTest[] | null;
}

export interface ScheduledTest {
  discipline: { name: string; teacherNames: string[] | null };
  lastModification?: Modification | null;
  description: RichText | null;
  lessonNumberInDiary?: number | null;
}

/** GET /study-year-periods */
export interface StudyPeriod {
  name: string;
  datePeriod: DatePeriod;
  typeCode: "ptid_Semester" | "ptid_Year" | "ptid_Month" | string;
}

// ---- /diary (only the fields we need to find past tests) ----

export interface LessonType {
  name: string;
  abbreviation?: string;
  lessonTypeId: "ltid_Lesson" | "ltid_Test" | string;
}

export interface DiaryEvaluation {
  id: number;
  value: string;
  valueFullName?: string | null;
  timeCreated: string;
  isNonAttendance: boolean;
  isWeighted: boolean;
  lesson: { date: string; type: LessonType; isTest: boolean; subject: string | null };
}

export interface DiaryLesson {
  lessonNumber?: number | null;
  classJournalName: string;
  roomNumber?: string | null;
  lessonSubjects: { value: RichText; isDraft: boolean; isTest: boolean; creation?: { authorName: string; timeModified: string } }[] | null;
  evaluations: DiaryEvaluation[] | null;
  scheduledTests: { description: RichText | null; lastModification?: Modification | null }[] | null;
}

export interface DiaryDay {
  date: string;
  isEmptyDay?: boolean;
  lessons: DiaryLesson[] | null;
}

// ---- /evaluations/{id} and /test-reports/{testId} ----

export interface EvaluationDetail {
  evaluation: { id: number; value: string; authorName: string; timeCreated: string; evaluationWeight?: string | null; testNotes?: string | null };
  lesson: {
    type: LessonType;
    lessonDate: string;
    lessonSubject: RichText | null;
    disciplineName: string;
    testId?: number | null;
    lessonNumberInDiary?: number | null;
  };
  statistics?: { chartItems: number[]; studentPlace: number; indexOfStudentEvaluation: number; averageClassEvaluation: string } | null;
}

export interface ChartItem {
  value: string;
  place: number;
  isCurrentUser: boolean;
}

export interface TestReport {
  disciplineName: string;
  date: string;
  evaluationType: "Numeric" | "Percent" | "AchievableResult" | "Weighted" | string;
  studentEvaluation: string;
  studentPointPercentage: string;
  averageClassPointPercentage: string;
  averageClassEvaluation: string;
  totals: { maxTestPoints: string; pointsOfStudent: string; averageClassPoints: string };
  testSubject: RichText | null;
  testQuestionReportItems: {
    orderNumber: number;
    questionText: string;
    maxPoints: string;
    pointsOfStudent: string;
    classAveragePoints: string;
    chartItems: ChartItem[] | null;
  }[] | null;
  chartItems: ChartItem[] | null;
  evaluationScaleItems: { evaluationValue: string; points: string; percent: string; isCurrentUserEvaluation: boolean }[] | null;
}

// ---- Normalised rows used by the UI ----

export interface UpcomingTest {
  key: string;
  date: string;
  subject: string;
  teachers: string[];
  description: RichText | null;
  lessonNumber?: number | null;
  lastModification?: Modification | null;
}

export interface PastTest {
  key: string;
  date: string;
  subject: string;
  lessonNumber?: number | null;
  topic: RichText | null;
  /** "Pārbaudes darbs" for ltid_Test, otherwise a test inside an ordinary lesson. */
  typeName: string;
  grade?: DiaryEvaluation;
}
