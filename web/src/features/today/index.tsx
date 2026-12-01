import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addDays, dayMonthShort, fullDate, isoDate, parseDate, plural, sameDay, startOfDay, startOfWeek } from "../../lib/format";
import { useBells, useHomeworkDone } from "../../lib/local";
import { useSubjectColors } from "../../lib/subjects";
import { Card, Subject } from "../../ui/Card";
import { Mark } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { Row, Ruled } from "../../ui/List";
import { Page } from "../../ui/Page";
import { ErrorState, Loading, Query } from "../../ui/States";
import {
  cap,
  isSchoolDay,
  isTestLesson,
  lessonsOf,
  sameSubject,
  useEvaluationsSummary,
  useTestSchedules,
  useWeek,
  weekdayWhen,
} from "../diary/data";
import { DayExtras, DayLessons } from "../diary/DayLessons";
import { LessonSheet, type OpenLesson } from "../diary/LessonSheet";
import { daysFrom, dueLabel, homeworkByDue, homeworkFor, useNow } from "../diary/plan";
import type { DiaryDay, Lesson, ScheduledTest, SummaryEvaluation, TestScheduleDay } from "../diary/types";
import { focusOf, Hero } from "./Hero";
import { Homework } from "./Homework";
import s from "./Today.module.css";

const TEST_HORIZON_DAYS = 10;
const NEW_GRADE_DAYS = 7;
const MAX_GRADES = 6;

export default function Today() {
  const now = useNow();
  const bells = useBells();
  const monday = startOfWeek(now);
  const thisWeek = useWeek(monday);
  const nextWeek = useWeek(addDays(monday, 7));
  const schedule = useTestSchedules();
  const [open, setOpen] = useState<OpenLesson | null>(null);

  const days = useMemo(() => [...(thisWeek.data ?? []), ...(nextWeek.data ?? [])], [thisWeek.data, nextWeek.data]);
  const due = useMemo(() => homeworkByDue(days), [days]);
  const todayDay = thisWeek.data?.find((d) => sameDay(parseDate(d.date), now));
  const nextSchool = days.find((d) => startOfDay(parseDate(d.date)) > startOfDay(now) && isSchoolDay(d));
  // Wait for next week too when this week has no further school day.
  const ready = thisWeek.isSuccess && (!!nextSchool || nextWeek.isSuccess || nextWeek.isError);

  const focus = focusOf(todayDay && isSchoolDay(todayDay) ? todayDay : undefined, nextSchool, bells, now);
  const focusDay = focus.kind === "none" ? undefined : focus.day;
  const fromToday = focus.kind === "now" || focus.kind === "next";
  // Homework and tests from the day in focus: today while school's on, otherwise tomorrow.
  const from = startOfDay(fromToday ? now : addDays(now, 1));

  // Homework due by the end of the focus day's week (and at least the next school day).
  const hwTo = addDays(startOfWeek(focusDay ? parseDate(focusDay.date) : now), 7);
  const hwEnd = nextSchool && parseDate(nextSchool.date) >= hwTo ? addDays(startOfDay(parseDate(nextSchool.date)), 1) : hwTo;
  const homework = [...due.values()].flat().filter((x) => {
    const d = parseDate(x.date);
    return d >= from && d < hwEnd;
  });

  const tests = upcomingTests(days, schedule.data ?? [], from, now);

  return (
    <Page title={fullDate(now)}>

      <div className={s.grid}>
        <div className={s.hero}>
          {thisWeek.isError ? (
            <Card>
              <ErrorState error={thisWeek.error} retry={() => thisWeek.refetch()} />
            </Card>
          ) : !ready ? (
            <Card>
              <Loading lines={3} />
            </Card>
          ) : (
            <Hero focus={focus} schedule={schedule.data} due={due} onOpen={setOpen} now={now} />
          )}
        </div>

        <Card
          className={s.lessons}
          flush
          title={focusDay ? dayTitle(focusDay, now) : "Stundas"}
          action={{ to: diaryLink(focusDay, now), label: "Dienasgrāmata" }}
        >
          <div className={s.flushBody}>
            {!ready ? (
              <Loading lines={6} />
            ) : focusDay ? (
              <>
                <DayLessons day={focusDay} schedule={schedule.data} due={due} onOpen={setOpen} now={now} />
                <DayExtras day={focusDay} />
              </>
            ) : (
              <p className={s.none}>Nākamajās divās nedēļās stundu nav.</p>
            )}
          </div>
        </Card>

        <Card
          className={s.homework}
          flush
          title={
            <>
              Mājasdarbi
              {ready && homework.length > 0 && <HomeworkCount items={homework.map((h) => h.task.id)} />}
            </>
          }
        >
          <div className={s.flushBody}>
            {!ready ? (
              <Loading lines={4} />
            ) : homework.length ? (
              <>
                <Homework items={homework} onOpen={setOpen} now={now} />
                <p className={s.hint}>Atzīmētais glabājas tikai šajā ierīcē, E-klasē tas neparādās.</p>
              </>
            ) : (
              <p className={s.none}>Šonedēļ uzdotu mājasdarbu nav.</p>
            )}
          </div>
        </Card>

        <Card className={s.tests} flush title="Pārbaudes darbi" action={{ to: "/tests", label: "Visi" }}>
          <div className={s.flushBody}>
            {!ready ? (
              <Loading lines={3} />
            ) : tests.length ? (
              <Ruled>
                {tests.map((t) => {
                  const urgent = daysFrom(t.date, now) <= 2;
                  const label = dueLabel(t.date, now);
                  return (
                    <Row key={`${t.date}-${t.subject}-${t.lessonNumber}`} onClick={() => setOpen(t.open)} trail={<span className={s.when}>{urgent ? <Mark>{label}</Mark> : label}</span>}>
                      <Subject name={t.subject} className={s.rowSubject} />
                    </Row>
                  );
                })}
              </Ruled>
            ) : (
              <p className={s.none}>{schedule.isError ? "Pārbaudes darbu grafiku neizdevās ielādēt." : `Tuvākajās ${TEST_HORIZON_DAYS} dienās pārbaudes darbu nav.`}</p>
            )}
          </div>
        </Card>

        <NewGrades className={s.grades} />
      </div>
      <LessonSheet open={open} onClose={() => setOpen(null)} />
    </Page>
  );
}

/** "3 jāizdara" — follows the device-local done state. */
function HomeworkCount({ items }: { items: number[] }) {
  const { isDone } = useHomeworkDone();
  const left = items.filter((id) => !isDone(id)).length;
  return <span className={s.count}>{left ? `${left} jāizdara` : "viss izdarīts"}</span>;
}

/** "Šodien", "Rīt", "Pirmdien", or the full date. */
function dayTitle(d: DiaryDay, now: Date) {
  const n = daysFrom(d.date, now);
  if (n === 0) return "Šodien";
  if (n === 1) return "Rīt";
  if (n < 7) return cap(weekdayWhen(parseDate(d.date)));
  return fullDate(d.date);
}

/** Diary link that opens the week of the day shown. */
function diaryLink(day: DiaryDay | undefined, now: Date) {
  if (!day) return "/diary";
  const m = startOfWeek(parseDate(day.date));
  return sameDay(m, startOfWeek(now)) ? "/diary" : `/diary?week=${isoDate(m)}`;
}

interface UpcomingTest {
  date: string;
  subject: string;
  lessonNumber?: number;
  open: OpenLesson;
}

/** Tests from `from` within the horizon: the published schedule plus test lessons already in the diary. */
function upcomingTests(days: DiaryDay[], schedule: TestScheduleDay[], from: Date, now: Date): UpcomingTest[] {
  const to = startOfDay(addDays(now, TEST_HORIZON_DAYS + 1));
  const inRange = (iso: string) => {
    const d = parseDate(iso);
    return d >= from && d < to;
  };
  const due = homeworkByDue(days);
  const out: UpcomingTest[] = [];
  for (const sd of schedule) {
    if (!inRange(sd.date)) continue;
    for (const t of sd.scheduledTests ?? []) {
      const diaryDay = days.find((d) => sameDay(parseDate(d.date), parseDate(sd.date)));
      const lesson =
        diaryDay && lessonsOf(diaryDay).find((l) => l.lessonNumber === t.lessonNumberInDiary && sameSubject(t.discipline.name, l.classJournalName));
      const l = lesson ?? lessonFromTest(t);
      out.push({
        date: sd.date,
        subject: t.discipline.name,
        lessonNumber: t.lessonNumberInDiary,
        open: { lesson: l, date: sd.date, test: true, scheduled: t, homework: homeworkFor(l, sd.date, due) },
      });
    }
  }
  for (const d of days) {
    if (!inRange(d.date)) continue;
    for (const l of lessonsOf(d)) {
      if (!isTestLesson(l)) continue;
      if (out.some((t) => sameDay(parseDate(t.date), parseDate(d.date)) && sameSubject(t.subject, l.classJournalName))) continue;
      out.push({ date: d.date, subject: l.classJournalName, lessonNumber: l.lessonNumber, open: { lesson: l, date: d.date, test: true, homework: homeworkFor(l, d.date, due) } });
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

function NewGrades({ className }: { className?: string }) {
  useSubjectColors();
  const q = useEvaluationsSummary();
  const navigate = useNavigate();
  return (
    <Card className={className} flush title="Jaunās atzīmes" action={{ to: "/grades", label: "Visas" }}>
      <div className={s.flushBody}>
        <Query q={q} lines={3}>
          {(data) => {
            const since = startOfDay(addDays(new Date(), -NEW_GRADE_DAYS));
            const recent: SummaryEvaluation[] = (data?.evaluations ?? [])
              .filter((e) => !e.isNonAttendance && (e.isNew || parseDate(e.timeCreated) >= since))
              .sort((a, b) => parseDate(b.timeCreated).getTime() - parseDate(a.timeCreated).getTime());
            if (!recent.length) return <p className={s.none}>Pēdējās {NEW_GRADE_DAYS} dienās jaunu atzīmju nav.</p>;
            const shown = recent.slice(0, MAX_GRADES);
            return (
              <>
                <Ruled>
                  {shown.map((e) => (
                    <Row
                      key={e.id}
                      lead={<Grade value={e.value} test={e.lesson?.isTest} label={e.disciplineName} />}
                      trail={
                        <span className={s.when}>
                          {e.isNew && <span className={s.newDot} title="Jauna" />}
                          {dayMonthShort(e.timeCreated)}
                        </span>
                      }
                      onClick={() => navigate(`/grades?g=${e.id}`)}
                    >
                      <Subject name={e.disciplineName} className={s.rowSubject} />
                      {e.lesson?.type?.name && e.lesson.type.name !== "Mācību stunda" && <span className={s.meta}>{e.lesson.type.name}</span>}
                      {e.isNew && <span className="visually-hidden">, jauna</span>}
                    </Row>
                  ))}
                </Ruled>
                {recent.length > shown.length && <p className={s.hint}>Un vēl {plural(recent.length - shown.length, "atzīme", "atzīmes")} sadaļā Atzīmes.</p>}
              </>
            );
          }}
        </Query>
      </div>
    </Card>
  );
}
