// What a parent account answers differently from a student's. Everything not listed here is shared.
import { FALLBACK, PARENT_PROFILES } from "../model/parent";
import { parentCtx, type Ctx, type ProfileDef } from "../model/profiles";
import { dayOf, dayOfId, daysBetween } from "../model/schedule";
import { hash } from "../rand";
import { ErrRes, type Route } from "../router";
import { addDays, endOfDayStamp, iso, stamp, stampAt, studyYear, today, type Year } from "../time";
import { routes as applications, reasonsByDay } from "./applications";
import { justified, range } from "./attendance";
import { unreadCount } from "./mail";

const PHONE = "20000001";
const yearName = (y: Year) => y.name.replace(" m.g.", ""); // the API sends just "2026./2027."
const yearJson = (y: Year) => ({ id: y.id, name: yearName(y), isCurrent: y.isCurrent, isNext: false, datePeriod: { from: stamp(y.start), to: endOfDayStamp(y.end) } });
/** The child's profile this year, if it is still the same one. */
const currentOf = (p: ProfileDef) => PARENT_PROFILES.find((x) => x.profileId === p.profileId && x.yearOffset === 0);

/** Behaviour entries, newest first (the only kind of teacher message seen so far). */
const teacherMessages = (ctx: Ctx) =>
  daysBetween(ctx, ctx.year.start, today()).reverse().flatMap((d) => (d.diary.behaviourEntries as { authorName: string; disciplineName: string; recordText: string; type: string }[]).map((b, i) => ({
    text: b.recordText, authorName: b.authorName, date: stamp(d.date), typeName: "Uzvedības ieraksts", id: `DEMO-BEHAVIOR-${iso(d.date)}-${i}`, isNew: d.date >= addDays(today(), -3),
    behaviorEntry: { disciplineName: b.disciplineName, type: b.type },
  })));

const news = (ctx: Ctx) => (ctx.profile.child === "madara" && ctx.year.isCurrent ? [
  { title: "Robotikas pulciņš bērniem", body: "<p>Partnera piedāvājums: bezmaksas izmēģinājuma nodarbība.</p><p></p><p>Pieteikšanās: <a href=\"https://example.org/robotika\">example.org/robotika</a></p>", lastModificationDate: stampAt(addDays(today(), -6), 11), attachments: [], type: "commercial", isNew: false, isImportant: false },
] : []);

function notifications(p: ProfileDef) {
  if (p.yearOffset) return { count: 0 };
  const ctx = parentCtx(p);
  const evaluationCount = daysBetween(ctx, addDays(today(), -60), today()).flatMap((d) => d.entries).filter((e) => e.evaluation?.isNew && !e.absent).length;
  const behaviorEntries = teacherMessages(ctx).filter((m) => m.isNew).length;
  const mailMessageCount = unreadCount(ctx);
  return {
    count: evaluationCount + behaviorEntries + mailMessageCount,
    summary: {
      evaluationCount, nonAttendanceCount: 0, teacherMessagesCount: { behaviorEntries, diaryAnnouncements: 0, total: behaviorEntries },
      mailMessageCount, surveyCount: 0, videoMeetingCount: 0, newsCount: { school: 0, commercial: 0, systemInformation: 0, total: 0 },
    },
  };
}

const profileJson = (p: ProfileDef) => ({
  identity: { profileId: p.profileId, classId: p.classId },
  user: {
    firstName: p.firstName, lastName: p.lastName, schoolName: p.school.name, className: p.className,
    personType: "Father", personTypeName: "tētis", studentDescription: `${p.className}, ${p.school.name}`,
  },
  notifications: notifications(p),
});

export const routes: Route[] = [
  ...applications,

  // The names are the child's, the role is the parent's; the parent's own name is nowhere in the API.
  ["GET", /^\/user$/, ({ ctx }) => {
    const { profile: p, year } = ctx;
    const current = currentOf(p);
    return {
      firstName: p.firstName, lastName: p.lastName, personType: "Father", personTypeName: "tētis", personTypeId: 4,
      school: { id: p.school.id, tenantId: "00000000-0000-4000-8000-000000000002", name: p.school.name, regionId: 1 },
      class: { id: p.classId, name: p.className, level: p.level, isCurrent: year.isCurrent },
      studyYearId: year.id, activeStudyYears: current ? [yearJson(studyYear())] : [], userPublicId: p.profileId,
      // Only the profile the login belongs to has these two.
      ...(p.profileId === FALLBACK.profileId ? { username: "vecaks.demo", emailAddress: "vecaks@example.org" } : {}),
      phoneNumber: PHONE, isArchived: !year.isCurrent, studyYear: yearJson(year),
      userSettings: { isTestSchedulerEnabled: true, isAdvertisingEnabled: true, isSmsSubscriber: false, isCommercialNewsSubscriber: true, isRecurringPaymentsEnabled: false, isRecurringPaymentsEnabledForFamily: false, hasAgreedToTerms: true },
      premiumSubscription: { isActive: true, endDate: stamp(addDays(today(), 200)), hasDiscount: true, isActiveTillEndOfYear: true }, // one for the whole family
    };
  }],

  // No `defaultProfile` for a parent, and no `inactiveProfiles` in past years.
  ["GET", /^\/user\/profiles\/by-year$/, () => {
    const studyYears = [...new Set(PARENT_PROFILES.map((p) => p.yearOffset))].sort((a, b) => a - b).map((off) => {
      const y = studyYear(off);
      const profiles = PARENT_PROFILES.filter((p) => p.yearOffset === off).map(profileJson);
      return { name: yearName(y), isCurrent: y.isCurrent, isNext: false, notificationCount: profiles.reduce((a, p) => a + p.notifications.count, 0), profiles, ...(y.isCurrent ? { inactiveProfiles: [] } : {}) };
    });
    return { studyYears, notificationCount: studyYears.reduce((a, y) => a + y.notificationCount, 0) };
  }],

  ["GET", /^\/family-members\/current-student\/settings$/, ({ ctx }) => {
    const id = Number(ctx.profile.profileId);
    return {
      familyMembers: [
        { userProfile: { phoneNumber: "+37120000003", ...(ctx.profile.level > 6 ? { emailAddress: `${ctx.profile.child}@example.org` } : {}), userPublicId: String(id + 1000) }, personType: "Student", personTypeName: "skolēns" },
        { userProfile: { phoneNumber: `+371${PHONE}`, userPublicId: String(id) }, personType: "Father", personTypeName: "tēvs" },
        { userProfile: { phoneNumber: "+37120000002", emailAddress: "mamma@example.org", userPublicId: String(id + 2000) }, personType: "Mother", personTypeName: "māte" },
      ],
    };
  }],

  ["GET", /^\/user-settings\/notifications\/[^/]+$/, () => ({
    sms: { isDiaryAnnouncementNotificationsEnabled: false, isEvaluationSummaryEnabled: false },
    email: { isDiaryAnnouncementNotificationsEnabled: false, isEvaluationSummaryEnabled: false, isCommunicationNotificationsEnabled: false, isIncomingMailMarkedAsRead: false },
    pushNotifications: {
      isDiaryAnnouncementNotificationsEnabled: false, isBehaviorEntryNotificationsEnabled: false, isEvaluationNotificationsEnabled: false,
      isNonAttendanceNotificationsEnabled: false, isHomeTaskNotificationsEnabled: false, isCommunicationNotificationsEnabled: true,
    },
  })],

  ["GET", /^\/student-join-offers$/, () => []],

  // An application becomes an excuse by the class teacher, who quotes the parent.
  ["GET", /^\/absence-excuses$/, ({ q, ctx }) => {
    const reasons = ctx.profile.school.applications === "forbidden" ? new Map<string, string>() : reasonsByDay(ctx);
    const subjects = ctx.profile.subjects!;
    const { first, last } = subjects[subjects.length - 1].teacher;
    return range(q, ctx).flatMap((d) => {
      const absent = d.entries.filter((e) => e.absent && justified(ctx, e));
      if (!absent.length) return [];
      const reason = reasons.get(iso(d.date));
      return [{
        period: { from: stamp(d.date), to: endOfDayStamp(d.date) }, type: absent.some((e) => e.absent === "s") ? "Sickness" : "Other",
        notes: reason ? `Vecāku komentārs: ${reason}` : `Nr. D-${hash(ctx.key, iso(d.date)) % 300}`,
        timeCreated: stampAt(d.date, 8, 11), authorUserId: 7_000_200, authorName: `${last} ${first}`,
      }];
    });
  }],

  ["GET", /^\/teacher-messages$/, ({ ctx }) => teacherMessages(ctx)],
  ["GET", /^\/news$/, ({ ctx }) => news(ctx)],
  ["GET", /^\/surveys$/, () => []],
  ["GET", /^\/video-meetings$/, () => []],

  // One school's own way of writing bell times: two lessons a row, dots, and unused rows as {}. The other two have none.
  ["GET", /^\/lesson-times$/, ({ ctx }) => (ctx.profile.school.applications === "riga" ? [
    { name: "1.-2.st", from: "8.45", to: "10.05" }, { name: "3.-4.st.", from: "10.25", to: "11.45" }, { name: "5.-6.st.", from: "12.15", to: "13.35" }, ...Array.from({ length: 12 }, () => ({})),
  ] : [])],

  ["GET", /^\/classes\/same-level$/, ({ ctx }) => ["a", "b", "c", "d"].map((x, i) => {
    const name = `${ctx.profile.level}.${x}`;
    return { id: name === ctx.profile.className ? ctx.profile.classId : ctx.profile.classId * 10 + i, name };
  })],

  // Upcoming homework. Some schools' lists stay empty although the diary has homework.
  ["GET", /^\/home-tasks$/, ({ ctx }) => (ctx.profile.child === "emils" || !ctx.year.isCurrent ? [] : daysBetween(ctx, addDays(today(), 1), addDays(today(), 14)).flatMap((d) => d.entries.flatMap((e) => e.lesson.homeTasks)))],
  ["GET", /^\/home-tasks\/(\d+)$/, ({ ctx }, m) => {
    const homeTask = dayOf(ctx, dayOfId(Number(m[1]))).entries.flatMap((e) => e.lesson.homeTasks).find((h: { id: number }) => h.id === Number(m[1]));
    if (!homeTask) return new ErrRes(404, "Home task not found", "NotFound");
    return { homeTask, ...(homeTask.areAnswersEnabled ? { messageThread: { messages: [] } } : {}) };
  }],

  ["GET", /^\/mail\/recipient-groups$/, ({ ctx }) => [
    { id: 142185, name: "Klases skolotāji" }, { id: 142186, name: "Darbinieki" }, { id: 142187, name: "Ģimene" }, { id: 142188, name: "Klasesbiedru vecāki" },
    ...(ctx.profile.child === "madara" ? [{ id: 142189, name: "Skolas padome" }] : []),
  ]],
];
