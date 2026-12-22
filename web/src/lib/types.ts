// Shared API types. Feature-specific types live in each feature folder.

export interface DatePeriod {
  from: string;
  to: string;
}

export interface StudyYear {
  id: number;
  name: string;
  isCurrent: boolean;
  isNext: boolean;
  datePeriod: DatePeriod;
}

/** GET /user. For a parent the name, school and class are the selected child's; only `personType` is the parent's. */
export interface User {
  firstName: string;
  lastName: string;
  personType: "Student" | "Mother" | "Father" | "OtherResponsiblePerson" | (string & {});
  personTypeName: string;
  school: { id: number; name: string };
  class: { id: number; name: string; level: number; isCurrent: boolean };
  studyYearId: number;
  studyYear: StudyYear;
  activeStudyYears: StudyYear[];
  userPublicId: string;
  /** Absent for a parent's children. */
  username?: string;
  emailAddress?: string;
  phoneNumber?: string;
  isArchived: boolean;
  premiumSubscription?: { isActive: boolean; endDate?: string; hasDiscount?: boolean; isActiveTillEndOfYear?: boolean };
}

export interface Attachment {
  id: string;
  name: string;
  sizeInBytes: number;
}

/** HTML text with attachments, as used by lesson topics, homework, mail, etc. */
export interface RichText {
  text: string | null;
  attachments?: Attachment[] | null;
}
