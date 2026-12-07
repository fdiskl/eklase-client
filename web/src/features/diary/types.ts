// Types for /diary, /test-schedules and /evaluations/summary, matched to real responses
// (explore/samples/diary*.json, test_schedules.json, evaluations_summary.json).
import type { RichText } from "../../lib/types";

export interface Modification {
  authorName: string;
  timeModified: string;
}

export interface LessonSubject {
  value: RichText;
  isDraft: boolean;
  isTest: boolean;
  creation?: Modification;
  lastModification?: Modification;
}

export interface HomeTask {
  id: number;
  task: RichText;
  /** Date of the lesson the homework is due for. */
  lessonDate: string;
  lessonNumberInDiary?: number;
  journalName: string;
  authorName: string;
  timeCreated: string;
  lastModification?: Modification;
  areAnswersEnabled: boolean;
  hasStudentAnswer: boolean;
}

export interface LessonType {
  name: string;
  abbreviation?: string;
  lessonTypeId: string;
}

export interface Evaluation {
  id: number;
  /** "8", "50%", "AP", "n" … */
  value: string;
  valueFullName?: string | null;
  timeCreated: string;
  isNonAttendance: boolean;
  nonAttendanceReason?: string | null;
  isWeighted: boolean;
  editedEvaluation?: { value: string } | null;
  lesson: { date: string; type?: LessonType | null; isTest: boolean; subject?: string | null };
  isNew: boolean;
  hasComments: boolean;
}

/** An assignment in an outside system (Uzdevumi.lv, Soma) attached to a lesson. */
export interface ThirdPartyEvent {
  applicationId?: string | number;
  /** "uzdevumi.lv" */
  applicationName?: string | null;
  name: string;
  /** Relative to my.e-klase.lv: an SSO hop (/Auth/OAuth/RemoteApp?…&destination_uri=…) into the other system. */
  url?: string | null;
  isDeleted?: boolean;
  status?: string | null;
  /** When it's open, e.g. 13:35–13:55 during the lesson. */
  timePeriod?: { from: string; to: string } | null;
  date?: string;
  lastModification?: Modification;
}

export interface Lesson {
  lessonNumber?: number;
  classJournalName: string;
  roomNumber?: string;
  isOnlyForCurrentWeek: boolean;
  lastModification?: Modification;
  lessonSubjects: LessonSubject[] | null;
  homeTasks: HomeTask[] | null;
  evaluations: Evaluation[] | null;
  scheduledTests: { description: RichText }[] | null;
  thirdPartyEvents: ThirdPartyEvent[] | null;
  videoMeetings: unknown[] | null;
}

export interface DiaryNote {
  teacherName: string;
  text: string;
  timeCreated: string;
}

export interface BehaviourEntry {
  authorName: string;
  disciplineName?: string | null;
  recordText: string;
  type: "positive" | "negative";
  timeCreated: string;
}

export interface DiaryDay {
  date: string;
  isEmptyDay: boolean;
  lessons: Lesson[] | null;
  diaryNotes: DiaryNote[] | null;
  behaviourEntries: BehaviourEntry[] | null;
  videoMeetings: unknown[] | null;
}

export interface ScheduledTest {
  discipline: { name: string; teacherNames?: string[] | null };
  description: RichText;
  lessonNumberInDiary?: number;
  lastModification?: Modification;
}

export interface TestScheduleDay {
  date: string;
  scheduledTests: ScheduledTest[] | null;
}

/** What a lesson modal shows. */
export interface OpenLesson {
  lesson: Lesson;
  date: string;
  test: boolean;
  scheduled?: ScheduledTest;
  /** Homework due for (or given in) this lesson; defaults to the lesson's own homeTasks. */
  homework?: HomeTask[];
  /** Last lesson number when `lesson` stands for a double period (see mergeRun). */
  to?: number;
}
