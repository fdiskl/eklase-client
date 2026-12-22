// Types for the profile feature. Shapes from explore/samples/user_profiles_by_year.json, links.json and
// user_settings_notifications.json. The /user type itself is shared (src/lib/types.ts).
import type { ProfileIdentity } from "../../lib/api";

export interface YearProfile {
  identity: ProfileIdentity;
  user: {
    firstName: string;
    lastName: string;
    schoolName: string;
    className: string;
    personType: string;
    personTypeName: string;
    studentDescription?: string;
  };
  /** `summary` only for a parent, this year. */
  notifications?: { count: number; summary?: { mailMessageCount?: number } | null } | null;
}

/** GET /user/profiles/by-year */
export interface ProfilesByYear {
  studyYears: {
    name: string;
    isCurrent: boolean;
    isNext: boolean;
    notificationCount: number;
    profiles: YearProfile[] | null;
    inactiveProfiles?: YearProfile[] | null;
  }[] | null;
  defaultProfile?: { profileId: string; classId: number } | null;
}

export interface Link {
  name: string;
  url: string;
  isSingleSignOn: boolean;
}

/** GET /links */
export interface Links {
  remoteSystemsLinks: Link[] | null;
  schoolLinks: Link[] | null;
}

/** GET /user-settings/notifications/{userPublicId} */
export interface NotificationSettings {
  sms?: Record<string, boolean> | null;
  email?: Record<string, boolean> | null;
  pushNotifications?: Record<string, boolean> | null;
}
