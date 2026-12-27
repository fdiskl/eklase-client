// /user, /user/profiles/by-year, /study-year-periods, /links, /lesson-times, /user-settings/notifications/{id}
import { PROFILES, type ProfileDef } from "../model/profiles";
import type { Route } from "../router";
import { addDays, endOfDayStamp, stamp, studyYear, type Year } from "../time";

const yearJson = (y: Year) => ({ id: y.id, name: y.name, isCurrent: y.isCurrent, isNext: false, datePeriod: { from: stamp(y.start), to: stamp(y.end) } });

const yearProfile = (p: ProfileDef) => ({
  identity: { profileId: p.profileId, classId: p.classId },
  user: {
    firstName: p.firstName, lastName: p.lastName, schoolName: p.school.name, className: p.className,
    personType: "Student", personTypeName: "skolēns", studentDescription: `${p.className}, ${p.school.name}`,
  },
  notifications: { count: p.yearOffset === 0 ? (p.child === "a" ? 3 : 1) : 0 },
});

export const MONTHS_LV = ["Janvāris", "Februāris", "Marts", "Aprīlis", "Maijs", "Jūnijs", "Jūlijs", "Augusts", "Septembris", "Oktobris", "Novembris", "Decembris"];

export function periods(y: Year) {
  const s = y.start.getFullYear();
  const out = [
    { name: "1. semestris", datePeriod: { from: stamp(y.start), to: endOfDayStamp(new Date(s, 11, 31)) }, typeCode: "ptid_Semester" },
    { name: "2. semestris", datePeriod: { from: stamp(new Date(s + 1, 0, 1)), to: endOfDayStamp(y.end) }, typeCode: "ptid_Semester" },
    { name: y.name.replace(" m.g.", ""), datePeriod: { from: stamp(y.start), to: endOfDayStamp(y.end) }, typeCode: "ptid_Year" },
  ];
  for (let i = 0; i < 12; i++) {
    const from = new Date(s, 8 + i, 1);
    const to = addDays(new Date(s, 9 + i, 1), -1);
    out.push({ name: MONTHS_LV[from.getMonth()], datePeriod: { from: stamp(from), to: endOfDayStamp(to) }, typeCode: "ptid_Month" });
  }
  return out;
}

export const routes: Route[] = [
  ["GET", /^\/user$/, ({ ctx }) => {
    const { profile: p, year } = ctx;
    return {
      firstName: p.firstName, lastName: p.lastName, personType: "Student", personTypeName: "skolēns", personTypeId: 3,
      school: { id: p.school.id, tenantId: "00000000-0000-4000-8000-000000000001", name: p.school.name, regionId: 1 },
      class: { id: p.classId, name: p.className, level: p.level, isCurrent: year.isCurrent },
      studyYearId: year.id, activeStudyYears: [yearJson(year)], userPublicId: `demo${p.profileId}`, username: `demo.${p.child}`,
      emailAddress: `${p.firstName.toLowerCase().replace("ī", "i")}@example.org`, phoneNumber: "+371 20000000", isArchived: !year.isCurrent,
      studyYear: yearJson(year),
      userSettings: { isTestSchedulerEnabled: true, isAdvertisingEnabled: false, isSmsSubscriber: false, isCommercialNewsSubscriber: false, hasAgreedToTerms: true },
      premiumSubscription: { isActive: true, endDate: stamp(addDays(new Date(), 200)), hasDiscount: false, isActiveTillEndOfYear: true },
    };
  }],

  ["GET", /^\/user\/profiles\/by-year$/, () => ({
    studyYears: [0, 1].map((off) => {
      const y = studyYear(off);
      return { name: y.name, isCurrent: y.isCurrent, isNext: false, notificationCount: off === 0 ? 4 : 0, profiles: PROFILES.filter((p) => p.yearOffset === off).map(yearProfile), inactiveProfiles: [] };
    }),
    defaultProfile: { profileId: PROFILES[0].profileId, classId: PROFILES[0].classId },
    notificationCount: 4,
  })],

  ["GET", /^\/study-year-periods$/, ({ ctx }) => periods(ctx.year)],

  ["GET", /^\/lesson-times$/, () => {
    const starts = ["08:30", "09:20", "10:20", "11:15", "12:10", "13:05", "14:00", "14:50", "15:40"];
    return starts.map((from, i) => {
      const [h, m] = from.split(":").map(Number);
      const e = h * 60 + m + 40;
      return { name: `${i + 1}. stunda`, from, to: `${String(Math.floor(e / 60)).padStart(2, "0")}:${String(e % 60).padStart(2, "0")}` };
    });
  }],

  ["GET", /^\/links$/, () => ({
    remoteSystemsLinks: [
      { name: "Uzdevumi.lv", url: "/Auth/OAuth/RemoteApp?appId=7&destination_uri=%2Fdemo", isSingleSignOn: true },
      { name: "Soma.lv", url: "/Auth/OAuth/RemoteApp?appId=8&destination_uri=%2Fdemo", isSingleSignOn: true },
    ],
    schoolLinks: [
      { name: "Skolas mājaslapa", url: "https://example.org/skola", isSingleSignOn: false },
      { name: "Ēdienkarte un pusdienu pieteikšana skolas ēdnīcā nākamajai nedēļai", url: "https://example.org/edienkarte", isSingleSignOn: false },
      { name: "Gara saite bez atstarpēm", url: `https://example.org/${"garais-celas-segments/".repeat(8)}`, isSingleSignOn: false },
      { name: "Skolas bibliotēkas katalogs", url: "https://example.org/biblioteka", isSingleSignOn: false },
      { name: "Mācību materiāli", url: "https://example.org/materiali", isSingleSignOn: false },
      { name: "Stundu saraksts", url: "https://example.org/stundu-saraksts", isSingleSignOn: false },
      { name: "Skolas pasākumu kalendārs", url: "https://example.org/pasakumi", isSingleSignOn: false },
      { name: "Skolas e-vide", url: "https://example.org/e-vide", isSingleSignOn: false },
    ],
  })],

  ["GET", /^\/user-settings\/notifications\/[^/]+$/, () => ({
    sms: { isDiaryAnnouncementNotificationsEnabled: false, isEvaluationSummaryEnabled: false },
    email: { isDiaryAnnouncementNotificationsEnabled: true, isEvaluationSummaryEnabled: false, isCommunicationNotificationsEnabled: true, isIncomingMailMarkedAsRead: false },
    pushNotifications: {
      isDiaryAnnouncementNotificationsEnabled: true, isBehaviorEntryNotificationsEnabled: true, isEvaluationNotificationsEnabled: true,
      isNonAttendanceNotificationsEnabled: true, isHomeTaskNotificationsEnabled: false, isCommunicationNotificationsEnabled: true,
    },
  })],
];
