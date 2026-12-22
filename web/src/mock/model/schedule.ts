// The generated school timetable and everything that hangs off a lesson (topic, homework, grade, absence, test).
// One source of truth: the diary, journals, grade summary, tests and attendance are all derived from `dayOf()`.
import { hash, rng, type Rng } from "../rand";
import { addDays, dayNumber, fromDayNumber, iso, stamp, stampAt, today, weekday, type Year } from "../time";
import { subjectsOf, type Ctx } from "./profiles";
import { teacherName, type Subject } from "./subjects";
import { attachment, homework, topic, type FileKind } from "./text";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Rich = { text: string | null; attachments: { id: string; name: string; sizeInBytes: number }[] };

export interface Entry {
  date: Date;
  n: number;
  subject: Subject;
  isTest: boolean;
  /** "s" sickness, "c" other, null = not absent */
  absent: "s" | "c" | null;
  lesson: any;
  evaluation: any | null;
  weight: number | null;
}

export interface Day {
  date: Date;
  entries: Entry[];
  holiday: boolean;
  diary: any;
}

const DAY_LESSONS = [8, 7, 9, 6, 7]; // Mon..Fri; Wed is the heaviest day
const FIRST_LESSON = [1, 1, 1, 2, 1]; // Thursday starts with lesson 2 (a gap)

const timetableCache = new Map<string, Subject[][]>();
function timetable(ctx: Ctx): Subject[][] {
  let t = timetableCache.get(ctx.profile.child);
  if (t) return t;
  const r = rng("timetable", ctx.profile.child);
  const subjects = subjectsOf(ctx);
  const dayLessons = ctx.profile.dayLessons ?? DAY_LESSONS;
  const total = dayLessons.reduce((a, b) => a + b, 0);
  const bag = [...subjects, ...subjects.slice(0, 15)];
  while (bag.length < total) bag.push(r.pick(subjects));
  const shuffled = r.shuffle(bag).slice(0, total);
  // Make a few double periods so lessons merge in the UI.
  for (const i of [1, 12, 20]) shuffled[i + 1] = shuffled[i];
  t = [];
  let at = 0;
  for (const n of dayLessons) {
    t.push(shuffled.slice(at, at + n));
    at += n;
  }
  timetableCache.set(ctx.profile.child, t);
  return t;
}

/** First school day on or after today: always has a test (so "tomorrow's test" and highlights show up). */
function isSchoolWeekday(d: Date) {
  return weekday(d) < 5;
}
export function firstSchoolDayFrom(d: Date): Date {
  let x = d;
  while (!isSchoolWeekday(x) || isHoliday(x)) x = addDays(x, 1);
  return x;
}

/** Holidays and days off, relative to today so they never go stale. */
export function isHoliday(d: Date) {
  const t = today();
  const wednesdayNextWeek = addDays(t, 7 - weekday(t) + 2);
  return iso(d) === iso(wednesdayNextWeek);
}
function isEmptyDay(d: Date) {
  const t = today();
  const fridayLastWeek = addDays(t, -weekday(t) - 3);
  return iso(d) === iso(fridayLastWeek);
}

const dayCache = new Map<string, Day>();

function normal(r: Rng, mean: number, sd: number) {
  return mean + sd * (r.next() + r.next() + r.next() + r.next() - 2) * 1.73;
}

function gradeValue(r: Rng, s: Subject, test: boolean): string {
  const num = () => String(Math.max(1, Math.min(10, Math.round(normal(r, s.skill - (test ? 0.4 : 0), 1.7)))));
  const pct = () => `${Math.max(4, Math.min(100, Math.round(normal(r, s.skill * 10 - (test ? 4 : 0), 14))))}%`;
  switch (s.style) {
    case "num": return num();
    case "pct": return pct();
    case "heavy": return r.chance(0.5) ? num() : pct();
    case "mixed": {
      const x = r.next();
      return x < 0.6 ? num() : x < 0.8 ? pct() : x < 0.9 ? "AP" : "ns";
    }
  }
}

// Ids carry the day and the lesson, plus the profile's own block, so siblings never share one.
export const evalId = (ctx: Ctx, date: Date, n: number) => 1_000_000_000 + ctx.idBlock * 10_000_000 + (dayNumber(date) % 100_000) * 100 + n;
export const homeworkId = (ctx: Ctx, date: Date, n: number) => 120_000_000 + ctx.idBlock * 10_000_000 + (dayNumber(date) % 100_000) * 100 + n;
/** The day an evaluation or homework id belongs to. */
export const dayOfId = (id: number) => fromDayNumber(Math.floor((id % 10_000_000) / 100));

const THIRD_PARTY = ["Uzdevumu komplekss: atkārtošana", "Tests tiešsaistē (15 min)", "Interaktīvā darba lapa"];
const BEHAVIOUR_POS = ["Palīdzēja klasesbiedram izprast uzdevumu un parādīja iniciatīvu.", "Teicami uzstājās klases priekšā."];
const BEHAVIOUR_NEG = ["Kavēja stundu ar sarunām, uzaicināts pēc stundas aprunāties ar skolotāju.", "Stundā netika izmantots mācību līdzeklis; nepieciešams atgādinājums par kārtību klasē."];

export function dayOf(ctx: Ctx, date: Date): Day {
  const key = `${ctx.key}|${iso(date)}`;
  const hit = dayCache.get(key);
  if (hit) return hit;
  const day = build(ctx, date);
  dayCache.set(key, day);
  return day;
}

function build(ctx: Ctx, date: Date): Day {
  const year: Year = ctx.year;
  const t = today();
  const wd = weekday(date);
  const inYear = date >= year.start && date <= year.end;
  const holiday = isHoliday(date) && inYear;
  const dr = rng("day", ctx.key, iso(date));
  const base = { date, entries: [] as Entry[], holiday };
  const emptyDiary = (notes: any[] = []) => ({ date: stamp(date), isEmptyDay: true, lessons: [], diaryNotes: notes, behaviourEntries: [], videoMeetings: [] });
  if (!inYear || wd >= 5 || (!ctx.year.isCurrent && date > t)) return { ...base, diary: emptyDiary() };
  if (holiday) {
    return { ...base, diary: emptyDiary([{ teacherName: "Skolas administrācija", text: "Brīvdiena: skolas dibināšanas diena. Nodarbību nav.", timeCreated: stampAt(addDays(date, -20), 10, 5) }]) };
  }
  if (isEmptyDay(date)) return { ...base, diary: emptyDiary() };

  const past = date < t;
  const isToday = date.getTime() === t.getTime();
  const sickDay = past && dr.chance(ctx.profile.sickRate ?? 0.05);
  const forcedTestDay = iso(date) === iso(firstSchoolDayFrom(addDays(t, 1))) && ctx.year.isCurrent;
  const subjects = timetable(ctx)[wd];
  const all = subjectsOf(ctx);
  const entries: Entry[] = [];

  subjects.forEach((s, i) => {
    const n = (ctx.profile.firstLesson ?? FIRST_LESSON)[wd] + i;
    const r = rng("lesson", ctx.key, iso(date), n);
    const isTest = (forcedTestDay && i === 2) || (n > 1 && s.name !== "Klases stunda" && r.chance(0.06));
    const absent: "s" | "c" | null = sickDay ? "s" : past && r.chance(ctx.profile.skipRate ?? 0.025) ? "c" : null;
    const gradeable = past || isToday;
    const teacher = teacherName(s);
    const authorTime = stampAt(addDays(date, -r.int(1, 6)), r.int(8, 19), r.int(0, 59), r.int(0, 59));

    // Topic
    const topicAttachments: Rich["attachments"] = r.chance(0.1) ? [attachment(r, hash(ctx.key, iso(date), n, "t"))] : [];
    let lessonSubjects: any[] | null = null;
    if (isTest) {
      lessonSubjects = [{ value: { text: `<p>Pārbaudes darbs: ${s.name.split(" (")[0]}, ${r.pick(["1. daļa", "kopsavilkums", "tēmu atkārtojums"])}</p>`, attachments: topicAttachments }, isDraft: false, isTest: true, creation: { authorName: teacher, timeModified: authorTime }, lastModification: { authorName: teacher, timeModified: authorTime } }];
    } else if ((gradeable && r.chance(0.92)) || (!gradeable && r.chance(0.3))) {
      lessonSubjects = [{ value: { text: topic(r), attachments: topicAttachments }, isDraft: false, isTest: false, creation: { authorName: teacher, timeModified: authorTime }, lastModification: { authorName: teacher, timeModified: authorTime } }];
    }

    // Homework due for this lesson
    const homeTasks: any[] = [];
    if (!isTest && r.chance(0.45)) {
      const atts: Rich["attachments"] = [];
      if (r.chance(0.3)) for (let k = r.int(1, 3); k > 0; k--) atts.push(attachment(r, hash(ctx.key, iso(date), n, "h", k)));
      homeTasks.push({
        id: homeworkId(ctx, date, n), task: { text: homework(r, n + dayNumber(date)), attachments: atts },
        lessonDate: stamp(date), lessonNumberInDiary: n, journalName: s.name, authorName: teacher, timeCreated: authorTime,
        lastModification: { authorName: teacher, timeModified: authorTime }, areAnswersEnabled: r.chance(0.1), hasStudentAnswer: false,
      });
    }

    // Grade or absence mark
    let evaluation: any = null;
    let weight: number | null = null;
    if (gradeable) {
      const id = evalId(ctx, date, n);
      const typeFor = isTest
        ? { name: "Pārbaudes darbs", abbreviation: "p.d.", lessonTypeId: "ltid_Test" }
        : { name: "Mācību stunda", lessonTypeId: "ltid_Lesson" };
      const lessonRef = { date: stamp(date), type: typeFor, isTest, subject: lessonSubjects?.[0]?.value.text ?? null };
      if (absent) {
        evaluation = { id, value: "n", timeCreated: stampAt(date, 9, 10), isNonAttendance: true, nonAttendanceReason: absent === "s" ? "Slimība" : "Cits iemesls", isWeighted: false, lesson: lessonRef, isNew: false, hasComments: false };
      } else if (isTest || r.chance(s.gradeRate)) {
        const weighted = isTest ? r.chance(0.8) : s.style === "heavy" && r.chance(0.2);
        if (weighted) weight = r.pick([10, 15, 20, 25, 30]);
        evaluation = {
          id, value: gradeValue(r, s, isTest), valueFullName: null, timeCreated: stampAt(date, 14, r.int(0, 59)), isNonAttendance: false,
          isWeighted: weighted, editedEvaluation: r.chance(0.05) ? { value: String(r.int(5, 9)) } : null, lesson: lessonRef,
          isNew: date >= addDays(t, -3), hasComments: r.chance(0.1),
        };
      }
    }

    // Upcoming tests
    const scheduledTests = isTest && !gradeable
      ? [{ description: { text: `<p>${r.pick(["Tēmu kopsavilkums, 1.–4. nodaļa", "Kontroldarbs: sagatavošanās materiāli pieejami e-vidē", "Pārbaudes darbs ar garu aprakstu: jāpārzina visi šī semestra jēdzieni, formulas un to pielietojums praktiskos uzdevumos"])}</p>`, attachments: r.chance(0.3) ? [attachment(r, hash(ctx.key, iso(date), n, "s"), "pdf")] : [] } }]
      : [];

    const lesson = {
      lessonNumber: n, classJournalName: s.name, lastModification: { authorName: teacher, timeModified: authorTime },
      roomNumber: s.room, lessonSubjects, homeTasks, evaluations: evaluation ? [evaluation] : [], isOnlyForCurrentWeek: false,
      thirdPartyEvents: r.chance(0.06) ? [{ applicationId: 7, applicationName: "uzdevumi.lv", name: r.pick(THIRD_PARTY), url: "/Auth/OAuth/RemoteApp?appId=7&destination_uri=%2Fdemo", isDeleted: false, status: "Active", timePeriod: { from: stampAt(date, 9, 0), to: stampAt(date, 9, 40) }, date: stamp(date) }] : [],
      scheduledTests, videoMeetings: [],
    };
    entries.push({ date, n, subject: s, isTest, absent, lesson, evaluation, weight });
  });

  const notes = dr.chance(0.07) ? [{ teacherName: teacherName(all[all.length - 1]), text: "Atgādinu: rīt ekskursija uz muzeju. Jābūt līdzi pusdienu pakai un siltam apģērbam. Izbraukšana plkst. 8:30 no skolas pagalma.", timeCreated: stampAt(addDays(date, -1), 15, 20) }] : [];
  const behaviour = past && dr.chance(ctx.profile.behaviourRate ?? 0.06) ? [dr.chance(0.5) ? { authorName: teacherName(all[0]), disciplineName: all[0].name, recordText: dr.pick(BEHAVIOUR_POS), type: "positive", timeCreated: stampAt(date, 11, 30) } : { authorName: teacherName(all[4]), disciplineName: all[4].name, recordText: dr.pick(BEHAVIOUR_NEG), type: "negative", timeCreated: stampAt(date, 12, 40) }] : [];
  const lessons = entries.map((e) => e.lesson);
  if (ctx.profile.club && wd === 2) lessons.push({ classJournalName: ctx.profile.club, lessonSubjects: [], homeTasks: [], evaluations: [], isOnlyForCurrentWeek: false, thirdPartyEvents: [], scheduledTests: [], videoMeetings: [] });
  return {
    ...base,
    entries,
    diary: { date: stamp(date), isEmptyDay: false, lessons, diaryNotes: notes, behaviourEntries: behaviour, videoMeetings: [] },
  };
}

/** Every day of a range (inclusive). */
export function daysBetween(ctx: Ctx, from: Date, to: Date): Day[] {
  const out: Day[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(dayOf(ctx, d));
  return out;
}

/** Graded entries of one subject up to today, oldest first. */
export function subjectEntries(ctx: Ctx, s: Subject, from: Date, to: Date): Entry[] {
  const end = to < today() ? to : today();
  const start = from > ctx.year.start ? from : ctx.year.start;
  return daysBetween(ctx, start, end).flatMap((d) => d.entries.filter((e) => e.subject === s));
}

export type { FileKind };
