import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { addDays, isoDate, dayMonth, dayMonthShort, fullDate, parseDate, plural, sameDay, startOfDay, startOfWeek, weekday } from "../../lib/format";
import { Mark } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { Row, Ruled } from "../../ui/List";
import { Page, Section } from "../../ui/Page";
import { Empty, ErrorState, Loading, Query } from "../../ui/States";
import {
  cap,
  isSchoolDay,
  isTestLesson,
  lessonsOf,
  plainText,
  realLessons,
  shortDay,
  sameSubject,
  useEvaluationsSummary,
  useTestSchedules,
  useWeek,
  weekdayWhen,
} from "../diary/data";
import { DayLessons } from "../diary/DayLessons";
import { LessonSheet, type OpenLesson } from "../diary/LessonSheet";
import type { DiaryDay, HomeTask, Lesson, ScheduledTest, SummaryEvaluation, TestScheduleDay } from "../diary/types";
import s from "./Today.module.css";

const TEST_HORIZON_DAYS = 14;
const NEW_GRADE_DAYS = 7;

export default function Today() {
  const now = new Date();
  const monday = startOfWeek(now);
  const thisWeek = useWeek(monday);
  const nextWeek = useWeek(addDays(monday, 7));
  const schedule = useTestSchedules();
  const [open, setOpen] = useState<OpenLesson | null>(null);

  const days = [...(thisWeek.data ?? []), ...(nextWeek.data ?? [])];
  const todayDay = thisWeek.data?.find((d) => sameDay(parseDate(d.date), now));
  const schoolToday = !!todayDay && isSchoolDay(todayDay);
  const nextSchool = days.find((d) => startOfDay(parseDate(d.date)) > startOfDay(now) && isSchoolDay(d));
  // Wait for next week too when this week has no further school day.
  const ready = thisWeek.isSuccess && (!!nextSchool || nextWeek.isSuccess || nextWeek.isError);
  const shownDay = schoolToday ? todayDay : nextSchool;

  let subtitle: string | undefined;
  if (ready) {
    if (schoolToday) subtitle = `Šodien ${plural(realLessons(todayDay!).length, "stunda", "stundas")}.`;
    else if (nextSchool) {
      const d = parseDate(nextSchool.date);
      const soon = (d.getTime() - startOfDay(now).getTime()) / 86_400_000 < 7;
      subtitle = soon ? `${cap(weekdayWhen(d))} skolā: ${dayMonth(d)}` : `Skolā atkal: ${fullDate(d)}`;
    } else subtitle = "Šodien stundu nav.";
  }

  return (
    <Page title={fullDate(now)} subtitle={subtitle}>
      <div className={s.layout}>
        <div className={s.main}>
          <Section
            title={!ready || schoolToday || !shownDay ? "Stundas" : `${cap(weekday(shownDay.date))}s stundas`}
            aside={
              <Link to={diaryLink(shownDay, now)} className={s.aside}>
                Dienasgrāmata
              </Link>
            }
          >
            {thisWeek.isError ? (
              <ErrorState error={thisWeek.error} retry={() => thisWeek.refetch()} />
            ) : !ready ? (
              <Loading lines={8} />
            ) : shownDay ? (
              <DayLessons day={shownDay} schedule={schedule.data} onOpen={setOpen} dense showHomework={false} />
            ) : (
              <Empty title="Nākamajās divās nedēļās stundu nav." hint="Citas nedēļas vari apskatīt dienasgrāmatā." />
            )}
          </Section>
        </div>
        <div className={s.side}>
          <Prepare ready={ready} days={days} nextSchool={nextSchool} schedule={schedule.data} scheduleError={schedule.isError} onOpen={setOpen} />
          <NewGrades />
        </div>
      </div>
      <LessonSheet open={open} onClose={() => setOpen(null)} />
    </Page>
  );
}

/** Diary link that opens the week of the day shown. */
function diaryLink(day: DiaryDay | undefined, now: Date) {
  if (!day) return "/diary";
  const m = startOfWeek(parseDate(day.date));
  return sameDay(m, startOfWeek(now)) ? "/diary" : `/diary?week=${isoDate(m)}`;
}

/** "rītdienai" / "pirmdienai" */
const forDay = (d: Date, now = new Date()) => (sameDay(d, addDays(now, 1)) ? "rītdienai" : `${weekday(d).toLocaleLowerCase("lv")}i`);

interface PrepareProps {
  ready: boolean;
  days: DiaryDay[];
  nextSchool?: DiaryDay;
  schedule?: TestScheduleDay[];
  scheduleError: boolean;
  onOpen: (o: OpenLesson) => void;
}

function Prepare({ ready, days, nextSchool, schedule, scheduleError, onOpen }: PrepareProps) {
  const now = new Date();
  if (!ready) {
    return (
      <Section title="Jāsagatavo">
        <Loading lines={4} />
      </Section>
    );
  }

  // Homework due on the next school day: tasks whose lessonDate is that day, wherever they appear in the diary.
  const homework: { task: HomeTask; lesson: Lesson; date: string }[] = [];
  if (nextSchool) {
    const due = parseDate(nextSchool.date);
    const seen = new Set<number>();
    for (const d of days)
      for (const l of lessonsOf(d))
        for (const h of l.homeTasks ?? []) {
          if (seen.has(h.id) || !sameDay(parseDate(h.lessonDate), due)) continue;
          seen.add(h.id);
          const dueLesson = lessonsOf(nextSchool).find((x) => x.lessonNumber === h.lessonNumberInDiary) ?? l;
          homework.push({ task: h, lesson: dueLesson, date: nextSchool.date });
        }
    homework.sort((a, b) => (a.task.lessonNumberInDiary ?? 99) - (b.task.lessonNumberInDiary ?? 99));
  }

  const tests = upcomingTests(days, schedule ?? [], now);

  return (
    <Section
      title="Jāsagatavo"
      aside={
        <Link to="/tests" className={s.aside}>
          Pārbaudes darbi
        </Link>
      }
    >
      <h3 className={s.sub}>{nextSchool ? `Mājasdarbi ${forDay(parseDate(nextSchool.date), now)}` : "Mājasdarbi"}</h3>
      {homework.length ? (
        <Ruled>
          {homework.map(({ task, lesson, date }) => {
            const text = plainText(task.task?.text);
            const files = task.task?.attachments?.length ?? 0;
            return (
              <Row
                key={task.id}
                lead={<span className={s.num}>{task.lessonNumberInDiary != null ? `${task.lessonNumberInDiary}.` : "–"}</span>}
                onClick={() => onOpen({ lesson, date, test: isTestLesson(lesson) })}
              >
                <span className={s.title}>{task.journalName}</span>
                {text && <span className={s.clamp}>{text}</span>}
                {files > 0 && <span className={s.meta}>{plural(files, "pielikums", "pielikumi")}</span>}
              </Row>
            );
          })}
        </Ruled>
      ) : (
        <p className={s.none}>{nextSchool ? "Uzdotu mājasdarbu nav." : "Tuvākajā laikā mācību dienu nav."}</p>
      )}

      <h3 className={s.sub}>Tuvākie pārbaudes darbi</h3>
      {tests.length ? (
        <Ruled>
          {tests.map((t) => (
            <Row
              key={`${t.date}-${t.subject}-${t.lessonNumber}`}
              lead={<span className={s.num}>{t.lessonNumber != null ? `${t.lessonNumber}.` : "–"}</span>}
              trail={<span className={s.when}>{shortDay(t.date, now)}</span>}
              onClick={() => onOpen(t.open)}
            >
              <span className={s.title}>
                <Mark>{t.subject}</Mark>
              </span>
              {t.text && <span className={s.clamp}>{t.text}</span>}
            </Row>
          ))}
        </Ruled>
      ) : (
        <p className={s.none}>{scheduleError ? "Pārbaudes darbu grafiku neizdevās ielādēt." : "Tuvākajās divās nedēļās pārbaudes darbu nav."}</p>
      )}
    </Section>
  );
}

interface UpcomingTest {
  date: string;
  subject: string;
  lessonNumber?: number;
  text: string;
  open: OpenLesson;
}

/** Tests after today within the horizon: the published schedule plus test lessons already in the diary. */
function upcomingTests(days: DiaryDay[], schedule: TestScheduleDay[], now: Date): UpcomingTest[] {
  const from = startOfDay(addDays(now, 1));
  const to = startOfDay(addDays(now, TEST_HORIZON_DAYS + 1));
  const inRange = (iso: string) => {
    const d = parseDate(iso);
    return d >= from && d < to;
  };
  const out: UpcomingTest[] = [];
  for (const sd of schedule) {
    if (!inRange(sd.date)) continue;
    for (const t of sd.scheduledTests ?? []) {
      const diaryDay = days.find((d) => sameDay(parseDate(d.date), parseDate(sd.date)));
      const lesson =
        diaryDay && lessonsOf(diaryDay).find((l) => l.lessonNumber === t.lessonNumberInDiary && sameSubject(t.discipline.name, l.classJournalName));
      out.push({
        date: sd.date,
        subject: t.discipline.name,
        lessonNumber: t.lessonNumberInDiary,
        text: plainText(t.description?.text),
        open: { lesson: lesson ?? lessonFromTest(t), date: sd.date, test: true, scheduled: t },
      });
    }
  }
  for (const d of days) {
    if (!inRange(d.date)) continue;
    for (const l of lessonsOf(d)) {
      if (!isTestLesson(l)) continue;
      if (out.some((t) => sameDay(parseDate(t.date), parseDate(d.date)) && sameSubject(t.subject, l.classJournalName))) continue;
      out.push({
        date: d.date,
        subject: l.classJournalName,
        lessonNumber: l.lessonNumber,
        text: plainText(l.scheduledTests?.[0]?.description?.text),
        open: { lesson: l, date: d.date, test: true },
      });
    }
  }
  return out.sort((a, b) => parseDate(a.date).getTime() - parseDate(b.date).getTime() || (a.lessonNumber ?? 0) - (b.lessonNumber ?? 0));
}

/** A lesson stand-in for a test that is beyond the loaded diary weeks. */
const lessonFromTest = (t: ScheduledTest): Lesson => ({
  lessonNumber: t.lessonNumberInDiary,
  classJournalName: t.discipline.name,
  isOnlyForCurrentWeek: false,
  lessonSubjects: [],
  homeTasks: [],
  evaluations: [],
  scheduledTests: [],
  thirdPartyEvents: [],
  videoMeetings: [],
});

function NewGrades() {
  const q = useEvaluationsSummary();
  const navigate = useNavigate();
  return (
    <Section
      title="Jaunās atzīmes"
      aside={
        <Link to="/grades" className={s.aside}>
          Visas atzīmes
        </Link>
      }
    >
      <Query q={q} lines={3}>
        {(data) => {
          const since = startOfDay(addDays(new Date(), -NEW_GRADE_DAYS));
          const recent: SummaryEvaluation[] = (data?.evaluations ?? [])
            .filter((e) => !e.isNonAttendance && (e.isNew || parseDate(e.timeCreated) >= since))
            .sort((a, b) => parseDate(b.timeCreated).getTime() - parseDate(a.timeCreated).getTime());
          if (!recent.length) return <p className={s.none}>Pēdējās {NEW_GRADE_DAYS} dienās jaunu atzīmju nav.</p>;
          return (
            <Ruled>
              {recent.map((e) => {
                const type = e.lesson?.type?.name;
                return (
                  <Row
                    key={e.id}
                    marked={e.isNew}
                    lead={<Grade value={e.value} test={e.lesson?.isTest} size="sm" label={e.disciplineName} />}
                    trail={<span className={s.when}>{dayMonthShort(e.timeCreated)}</span>}
                    onClick={() => navigate(`/grades?g=${e.id}`)}
                  >
                    <span className={s.title}>{e.disciplineName}</span>
                    <span className={s.meta}>
                      {type && type !== "Mācību stunda" ? `${type}, ` : ""}
                      {dayMonthShort(e.lesson.date)} stundā
                      {e.isNew && <span className="visually-hidden">, jauna</span>}
                    </span>
                  </Row>
                );
              })}
            </Ruled>
          );
        }}
      </Query>
    </Section>
  );
}
