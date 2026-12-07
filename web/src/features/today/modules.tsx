import { Link } from "react-router-dom";
import { CalendarX2, StickyNote, ThumbsDown, ThumbsUp } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { addDays, dayMonthShort, fullDate, parseDate, plural, sameDay, startOfDay } from "../../lib/format";
import { useBells, useGradesSeen } from "../../lib/local";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Subject, SubjectDot } from "../../ui/Card";
import { Button, Chevron, Mark } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { Modal } from "../../ui/Modal";
import { Query } from "../../ui/States";
import { defaultPeriod, flatten, usePeriods, useStats } from "../attendance/data";
import { cap, plainText, topicText, weekdayAbbr } from "../diary/data";
import { DayExtras } from "../diary/DayExtras";
import { TestMark } from "../diary/Markers";
import { DayLessons } from "../diary/DayLessons";
import { homeworkLines, testText } from "../diary/LessonCard";
import { daysFrom, dayTimes, dayTitle, dueLabel, openRun, orderedLessons, runNumbers, runState, runTimes, singles, withGaps, type DueTask } from "../diary/plan";
import { useMedia } from "@/lib/useMedia";
import type { DiaryDay, OpenLesson, TestScheduleDay } from "../diary/types";
import { useSummary } from "../grades/data";
import type { Evaluation } from "../grades/types";
import { useGradeParam, useGradePreload } from "../grades/GradeSheet";
import { LIST, Module, ROW } from "./Module";
import { noteDays, type UpcomingTest } from "./upcoming";

interface Plan {
  schedule?: TestScheduleDay[];
  due: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

const NOTICE_DAYS = 6;

/** Out of the ordinary in the last week: unexcused absences, notes and behaviour entries. */
export function Notices({ days, now }: { days: DiaryDay[]; now: Date }) {
  useSubjectColors();
  const periods = usePeriods();
  const period = periods.data && defaultPeriod(periods.data);
  const stats = useStats(period);
  const [modal, setModal] = useState<"absences" | DiaryDay | null>(null);

  const absences = stats.data ? flatten(stats.data).filter((a) => a.reason === "unjustified" && daysFrom(a.date, now) >= -NOTICE_DAYS) : [];
  const notes = noteDays(days, now);
  if (!absences.length && !notes.length) return null;
  const noteDay = modal && modal !== "absences" ? modal : null;

  return (
    <Module title="Ņem vērā">
      <ul className={LIST}>
        {notes.flatMap((d) => [
          ...(d.behaviourEntries ?? []).map((b, i) => (
            <Notice
              key={`${d.date}b${i}`}
              icon={b.type === "negative" ? <ThumbsDown className="text-destructive" /> : <ThumbsUp className="text-grade-top" />}
              title={`${b.type === "negative" ? "Aizrādījums" : "Uzslava"}${b.disciplineName ? `, ${b.disciplineName}` : ""}`}
              text={plainText(b.recordText)}
              when={dueLabel(d.date, now)}
              onClick={() => setModal(d)}
            />
          )),
          ...(d.diaryNotes ?? []).map((n, i) => <Notice key={`${d.date}n${i}`} icon={<StickyNote />} title="Klases audzinātājas piezīme" text={plainText(n.text)} when={dueLabel(d.date, now)} onClick={() => setModal(d)} />),
        ])}
        {absences.length > 0 && (
          <Notice
            icon={<CalendarX2 className="text-destructive" />}
            title={plural(absences.length, "neattaisnots kavējums", "neattaisnoti kavējumi")}
            text={[...new Set(absences.map((a) => a.subject))].join(", ")}
            onClick={() => setModal("absences")}
          />
        )}
      </ul>

      <Modal open={!!noteDay} onClose={() => setModal(null)} title="Piezīmes" description={noteDay ? fullDate(noteDay.date) : undefined}>
        {noteDay && <DayExtras day={noteDay} />}
      </Modal>
      <Modal
        open={modal === "absences"}
        onClose={() => setModal(null)}
        title="Neattaisnotie kavējumi"
        footer={
          <Link to="/attendance" className="py-2 text-sm font-semibold text-primary hover:underline">
            Visi kavējumi
          </Link>
        }
      >
        <ul className={LIST}>
          {absences.map((a) => (
            <li key={a.id} className="flex justify-between gap-4 py-3">
              <Subject name={a.subject} className="font-semibold" />
              <span className="shrink-0 text-sm text-muted-foreground">{cap(dueLabel(a.date, now))}</span>
            </li>
          ))}
        </ul>
      </Modal>
    </Module>
  );
}

function Notice({ icon, title, text, when, onClick }: { icon: ReactNode; title: string; text: string; when?: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" className={cn(ROW, "items-start")} onClick={onClick}>
        <span aria-hidden className="mt-0.5 text-muted-foreground [&>svg]:size-5">
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{title}</span>
          <span className="line-clamp-2 text-[0.9375rem] leading-snug text-muted-foreground">{text}</span>
        </span>
        {when && <span className="shrink-0 pt-0.5 text-sm text-muted-foreground">{when}</span>}
      </button>
    </li>
  );
}

const MAX_TESTS = 3;

/** "rīt", "parīt", "pēc 6 dienām". */
function countdown(iso: string, now: Date) {
  const n = daysFrom(iso, now);
  return n <= 2 ? dueLabel(iso, now) : `pēc ${n % 10 === 1 && n % 100 !== 11 ? `${n} dienas` : `${n} dienām`}`;
}

export function Tests({ tests, onOpen, now }: { tests: UpcomingTest[]; onOpen: (o: OpenLesson) => void; now: Date }) {
  useSubjectColors();
  if (!tests.length) return null;
  return (
    <Module title="Pārbaudes darbi" collapsible count={<TestsCount tests={tests} now={now} />} action={{ to: "/tests", label: "Visi" }}>
      <ul className={LIST}>
        {tests.slice(0, MAX_TESTS).map((t) => (
          <li key={`${t.date}${t.subject}${t.lessonNumber}`}>
            <button type="button" className={cn(ROW, "items-start")} onClick={() => onOpen(t.open)}>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2 font-semibold">
                  <SubjectDot name={t.subject} />
                  <span>{t.subject}</span>
                </span>
                {t.topic && <span className="line-clamp-2 text-[0.9375rem] leading-snug text-muted-foreground">{t.topic}</span>}
              </span>
              <span className="shrink-0 text-right text-sm text-muted-foreground">
                <span className="block font-semibold text-foreground">{daysFrom(t.date, now) <= 2 ? <Mark>{countdown(t.date, now)}</Mark> : countdown(t.date, now)}</span>
                {daysFrom(t.date, now) > 2 && (
                  <span className="block">
                    {weekdayAbbr(parseDate(t.date))}, {dayMonthShort(t.date)}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Module>
  );
}

/** "2, tuvākais rīt": how many and when the first one is, which is all a folded heading shows. */
function TestsCount({ tests, now }: { tests: UpcomingTest[]; now: Date }) {
  const first = countdown(tests[0].date, now);
  return (
    <>
      {tests.length}, tuvākais {daysFrom(tests[0].date, now) <= 2 ? <Mark>{first}</Mark> : first}
    </>
  );
}

/**
 * A school day as a table: number and times, subject and room, then the topic and homework written out in full.
 * Phones get the diary's day view instead (a table that wide doesn't fit). Every lesson is its own row.
 */
export function Day({ day, schedule, due, onOpen, now, onPrev, onNext }: Plan & { day: DiaryDay; onPrev?: () => void; onNext?: () => void }) {
  useSubjectColors();
  const bells = useBells();
  const wide = useMedia("(min-width: 900px)");
  const span = dayTimes(bells, day);
  const lessons = orderedLessons(day);
  const isToday = sameDay(parseDate(day.date), now);
  return (
    <Module title={dayTitle(day.date, now)} count={span ? span.join("–") : plural(lessons.length, "stunda", "stundas")} nav={
        <>
          <Button variant="icon" className="size-9" aria-label="Iepriekšējā mācību diena" disabled={!onPrev} onClick={onPrev}>
            <Chevron dir="left" />
          </Button>
          <Button variant="icon" className="size-9" aria-label="Nākamā mācību diena" disabled={!onNext} onClick={onNext}>
            <Chevron />
          </Button>
        </>
      }
      action={{ to: "/diary", label: "Nedēļa" }}
    >
      {!wide ? (
        <div className="pt-3">
          <DayLessons day={day} schedule={schedule} due={due} onOpen={onOpen} now={now} gaps />
        </div>
      ) : (
        <table className="w-full table-fixed border-collapse text-left">
          <caption className="sr-only">{fullDate(day.date)}: stundas</caption>
          <colgroup>
            <col className="w-24" />
            <col className="w-[24%]" />
            <col />
            <col />
          </colgroup>
          <thead>
            <tr className="text-sm text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">
                Stunda
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Priekšmets
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Tēma
              </th>
              <th scope="col" className="py-2 font-medium">
                Mājasdarbs
              </th>
            </tr>
          </thead>
          <tbody>
            {withGaps(singles(lessons)).map((run, i) => {
              if (typeof run === "number") {
                const times = bells[run];
                return (
                  <tr key={`gap-${run}`} className="h-14 border-t align-top text-muted-foreground">
                    <td className="py-3 pr-3 pl-2 tabular-nums">
                      <span className="block font-bold">
                        {run}.<span className="visually-hidden"> stunda, brīva</span>
                      </span>
                      {times && (
                        <span className="block text-sm">
                          {times[0]}–{times[1]}
                        </span>
                      )}
                    </td>
                    <td colSpan={3} />
                  </tr>
                );
              }
              const o = openRun(run, day.date, schedule, due);
              const l = o.lesson;
              const room = l.roomNumber?.trim();
              const times = runTimes(bells, run);
              const state = isToday ? runState(bells, run, now) : null;
              const test = testText(o);
              const topic = topicText(l);
              const homework = homeworkLines(o, now);
              return (
                <tr
                  key={i}
                  style={subjectStyle(l.classJournalName)}
                  className={cn("cursor-pointer border-t align-top hover:bg-accent", state === "current" && "bg-[color-mix(in_srgb,var(--subj)_16%,var(--sheet))] outline-2 -outline-offset-2 outline-foreground")}
                  onClick={() => onOpen(o)}
                >
                  <td className="py-3 pr-3 pl-2 tabular-nums">
                    <span className={cn("block font-bold", state === "past" && "text-muted-foreground")}>{runNumbers(run)}</span>
                    {times && (
                      <span className="block text-sm text-muted-foreground">
                        {times[0]}–{times[1]}
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <button type="button" className="flex items-baseline gap-2 text-left font-semibold" onClick={(e) => (e.stopPropagation(), onOpen(o))}>
                      <SubjectDot name={l.classJournalName} />
                      <span className={cn("wrap-anywhere", state === "past" && "font-normal text-muted-foreground")}>{l.classJournalName}</span>
                    </button>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                      {room && <span>kab. {room}</span>}
                      {l.isOnlyForCurrentWeek && <span>izmaiņa</span>}
                      {state === "current" && <Mark>tagad</Mark>}
                      {state === "past" && <span className="visually-hidden">beigusies</span>}
                      {o.test && <TestMark />}
                      {(l.evaluations ?? []).map((e) => (e.isNonAttendance ? <span key={e.id}>{e.value}</span> : <Grade key={e.id} value={e.value} test={e.lesson?.isTest} size="sm" label={l.classJournalName} />))}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-[0.9375rem] leading-snug wrap-anywhere">
                    {test && (
                      <span className="mb-1 block">
                        <span className="font-semibold">Pārbaudes darbs: </span>
                        {test}
                      </span>
                    )}
                    {topic || (!test && <span className="text-muted-foreground">Nav ierakstīta</span>)}
                  </td>
                  <td className="py-3 pr-2 text-[0.9375rem] leading-snug wrap-anywhere">
                    {homework.length ? homework.map((h, k) => (
                      <span key={k} className="block not-first:mt-1">
                        {h}
                      </span>
                    )) : <span className="text-muted-foreground">Nav</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Module>
  );
}

/** What a grade was for: the lesson type when it isn't an ordinary lesson, then the lesson's topic. */
function GradeFor({ e }: { e: Evaluation }) {
  const type = e.lesson.type.name !== "Mācību stunda" ? e.lesson.type.name : "";
  const topic = plainText(e.lesson.subject);
  if (!type && !topic) return null;
  return (
    <span className="line-clamp-1 text-sm text-muted-foreground wrap-anywhere">
      {type && <span className="font-medium">{type}{topic && ": "}</span>}
      {topic}
    </span>
  );
}

const NEW_GRADE_DAYS = 7;
const MIN_GRADES = 3;
const MAX_GRADES = 5;

/** Grades from the last week, topped up with the latest older ones so there are always a few. */
export function Grades({ now }: { now: Date }) {
  useSubjectColors();
  const q = useSummary();
  const [, openGrade] = useGradeParam();
  const preload = useGradePreload();
  const { isSeen } = useGradesSeen();
  const unseen = (q.data?.evaluations ?? []).filter((e) => !e.isNonAttendance && e.isNew && !isSeen(e.id)).length;

  return (
    <Module title="Pēdējās atzīmes" collapsible count={unseen > 0 ? <Mark>{plural(unseen, "jauna", "jaunas")}</Mark> : undefined} action={{ to: "/grades", label: "Visas" }}>
      <Query q={q} lines={3}>
        {(data) => {
          const since = startOfDay(addDays(now, -NEW_GRADE_DAYS));
          const all = (data?.evaluations ?? [])
            .filter((e) => !e.isNonAttendance)
            .map((e) => (e.isNew && isSeen(e.id) ? { ...e, isNew: false } : e))
            .sort((a, b) => Number(b.isNew) - Number(a.isNew) || parseDate(b.timeCreated).getTime() - parseDate(a.timeCreated).getTime());
          const fresh = all.filter((e) => e.isNew || parseDate(e.timeCreated) >= since).length;
          const recent = all.slice(0, Math.max(fresh, MIN_GRADES));
          if (!recent.length) return <p className="py-3 text-muted-foreground">Šajā periodā atzīmju vēl nav.</p>;
          return (
            <>
              <ul className={LIST}>
                {recent.slice(0, MAX_GRADES).map((e) => (
                  <li key={e.id}>
                    <button type="button" className={ROW} onClick={() => openGrade(e.id)} {...preload(e.id)}>
                      <Grade value={e.value} test={e.lesson.isTest} label={e.disciplineName} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2 font-semibold">
                          <SubjectDot name={e.disciplineName ?? ""} />
                          <span className="truncate">{e.disciplineName}</span>
                        </span>
                        <GradeFor e={e} />
                      </span>
                      <span className="shrink-0 text-sm text-muted-foreground">{e.isNew ? <Mark>jauna</Mark> : sameDay(parseDate(e.timeCreated), now) ? "šodien" : dayMonthShort(e.timeCreated)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {recent.length > MAX_GRADES && <p className="pt-2 text-sm text-muted-foreground">Un vēl {plural(recent.length - MAX_GRADES, "atzīme", "atzīmes")}.</p>}
            </>
          );
        }}
      </Query>
    </Module>
  );
}
