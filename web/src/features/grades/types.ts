// Response types for the Grades endpoints (see docs/API.md §5 and samples in explore/samples).
import type { DatePeriod, RichText } from "../../lib/types";

/** `{value: 8.22, stringValue: "8,22"}` used by the newer chart endpoints. */
export interface ChartNumber {
  value: number;
  stringValue: string;
}

export interface LessonType {
  name: string;
  abbreviation?: string;
  lessonTypeId: string;
}

/** A grade as it appears in diary, summary and journal reports. */
export interface Evaluation {
  id: number;
  value: string;
  timeCreated: string;
  /** Only in /evaluations/summary. */
  disciplineName?: string;
  isNonAttendance: boolean;
  isWeighted: boolean;
  isNew: boolean;
  hasComments: boolean;
  lesson: {
    date: string;
    type: LessonType;
    isTest: boolean;
    /** HTML */
    subject: string | null;
  };
}

/** GET /study-year-periods */
export interface StudyPeriod {
  name: string;
  datePeriod: DatePeriod;
  typeCode: "ptid_Semester" | "ptid_Year" | "ptid_Month" | string;
}

/** GET /evaluations/summary */
export interface EvaluationsSummary {
  evaluations: Evaluation[] | null;
  nonAttendances: unknown[] | null;
  /** Ours: built from the diary because the account has no subscription (see grades/data.ts). */
  fromDiary?: boolean;
}

/** GET /evaluations/{id} */
export interface EvaluationDetail {
  evaluation: {
    id: number;
    value: string;
    authorName: string;
    timeCreated: string;
    /** "10,00%" */
    evaluationWeight?: string | null;
    testNotes?: string | null;
    achievementRecordText?: string | null;
  };
  lesson: {
    type: LessonType;
    lessonDate: string;
    lessonSubject: RichText | null;
    disciplineName: string;
    testId?: number | null;
    lessonNumberInDiary?: number | null;
    creation?: { authorName: string; timeCreated: string } | null;
    lastModification?: { authorName: string; timeModified: string } | null;
  };
  editedEvaluations: { value?: string; authorName?: string; timeModified?: string; timeCreated?: string }[] | null;
  statistics: {
    /** Every grade in the class, sorted descending. */
    chartItems: number[] | null;
    studentPlace: number;
    indexOfStudentEvaluation: number;
    averageClassEvaluation: string;
  } | null;
}

/** GET /journals */
export interface JournalId {
  classId: number;
  disciplineId: number;
  groupIndex: number;
  joinedGroupId: number;
}
export interface Journal {
  journalId: JournalId;
  name: string;
  journalTeachers: { firstName: string; lastName: string }[] | null;
}

/** GET /journal-reports */
export interface JournalLessonRecord {
  subjectWithAttachments: RichText | null;
  homeTasks: unknown[] | null;
  lessonType: string;
  lessonTypeCode: string;
  evaluation?: Evaluation | null;
}
export interface JournalItem {
  date: string;
  lessonNumber: number;
  entryType: string;
  lessonTypeGlobalIdentity: string;
  isTest: boolean;
  isDraft: boolean;
  isWeightedEvaluation: boolean;
  record: {
    lesson?: JournalLessonRecord | null;
    specialLesson?: JournalLessonRecord | null;
    behaviourEntry?: unknown;
  } | null;
}
export interface JournalChartData {
  /** Every classmate's average, sorted descending. */
  chartItems: number[] | null;
  studentPlace: number;
  indexOfStudentEvaluation: number;
  averageClassEvaluation: ChartNumber | null;
  studentEvaluation: ChartNumber | null;
}
export interface JournalReport {
  teacherName: string;
  journalItems: JournalItem[] | null;
  charts: {
    decimalChartData?: JournalChartData | null;
    percentChartData?: JournalChartData | null;
    achievableResultChartData?: JournalChartData | null;
    /** Classmates' weighted averages; indexOfStudentEvaluation is -1 (and studentEvaluation missing) at times. */
    weightedChartData?: JournalChartData | null;
  } | null;
  allEvaluationsCharts: { type: string; chartItems: { value: number; lessonDate: string }[] | null }[] | null;
  thirdPartyEvents: unknown[] | null;
  nonAttendancesByType: { justified: unknown[]; nonJustified: unknown[]; total: number; attendableLessonsCount: number } | null;
  /** Ours: built from the diary because the account has no subscription (see grades/data.ts). */
  fromDiary?: boolean;
  /** Ours: when the class charts in it were shared by a classmate's account (ms), see grades/shared.ts. */
  sharedAt?: number;
}

/** GET /evaluation-ratings (premium) */
export type RatingScale = "Numeric" | "Percent" | "Weighted" | "AchievableResult";
export interface RatingByDiscipline {
  disciplineId: number;
  disciplineName: string;
  averageClassEvaluation: ChartNumber;
  averageStudentEvaluation: ChartNumber;
  isStudentEvaluationHigherOrEqualToClassEvaluation: boolean;
}
export interface RatingsEntry {
  type: RatingScale | string;
  charts: {
    averageEvaluationsByDisciplineChart: {
      chartValues: RatingByDiscipline[] | null;
      averageClassEvaluationTotal: ChartNumber | null;
      averageStudentEvaluationTotal: ChartNumber | null;
    } | null;
    studentAverageEvaluationsCharts: {
      chartsByDiscipline: {
        disciplineId: number;
        disciplineName: string;
        averageClassEvaluationTotal: ChartNumber | null;
        chartValues: { evaluation: ChartNumber; isCurrentStudent: boolean }[] | null;
      }[] | null;
      summaryChartForAllDisciplines?: {
        averageClassEvaluationTotal: ChartNumber | null;
        chartValues: { evaluation: ChartNumber; isCurrentStudent: boolean }[] | null;
      } | null;
    } | null;
  };
}

/** GET /test-reports/{testId} */
export interface TestReport {
  disciplineName: string;
  date: string;
  evaluationType: string;
  studentEvaluation: string;
  studentPointPercentage: string;
  averageClassPointPercentage: string;
  averageClassEvaluation: string;
  totals: { maxTestPoints: string; pointsOfStudent: string; averageClassPoints: string } | null;
  testSubject: RichText | null;
  testQuestionReportItems:
    | {
        orderNumber: number;
        questionText: string;
        maxPoints: string;
        pointsOfStudent: string;
        classAveragePoints: string;
        chartItems: { value: string; place: number; isCurrentUser: boolean }[] | null;
      }[]
    | null;
  chartItems: { value: string; place: number; isCurrentUser: boolean }[] | null;
  evaluationScaleItems: { evaluationValue: string; points: string; percent: string; isCurrentUserEvaluation: boolean }[] | null;
}
