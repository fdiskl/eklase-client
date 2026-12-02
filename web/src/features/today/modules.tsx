import { Link } from "react-router-dom";
import { CalendarX2, StickyNote, ThumbsDown, ThumbsUp } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { addDays, dayMonthShort, fullDate, parseDate, plural, sameDay, startOfDay } from "../../lib/format";
import { useBells } from "../../lib/local";
import { useSubjectColors } from "../../lib/subjects";
import { Subject, SubjectDot } from "../../ui/Card";
import { Mark } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { Modal } from "../../ui/Modal";
import { Query } from "../../ui/States";
import { defaultPeriod, flatten, usePeriods, useStats } from "../attendance/data";
import { cap, plainText, weekdayAbbr } from "../diary/data";
import { DayExtras } from "../diary/DayExtras";
import { TestMark } from "../diary/Markers";
import { daysFrom, dayTimes, dayTitle, dueLabel, hasBells, openRun, orderedLessons, runNumbers, runsOf, runState, runTimes, type DueTask } from "../diary/plan";
import type { DiaryDay, OpenLesson, TestScheduleDay } from "../diary/types";
import { useSummary } from "../grades/data";
import { useGradeParam } from "../grades/GradeSheet";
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
    <Module title="Pārbaudes darbi" count={tests.length > MAX_TESTS ? `${MAX_TESTS} no ${tests.length}` : undefined} action={{ to: "/tests", label: "Visi" }}>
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

/** A school day as a plain list: time, subject, room. Lessons that are over are dimmed, the one on now is marked. */
export function Day({ day, schedule, due, onOpen, now }: Plan & { day: DiaryDay }) {
  useSubjectColors();
  const bells = useBells();
  const span = dayTimes(bells, day);
  const lessons = orderedLessons(day);
  const isToday = sameDay(parseDate(day.date), now);
  return (
    <Module title={dayTitle(day.date, now)} count={span ? span.join("–") : plural(lessons.length, "stunda", "stundas")} action={{ to: "/diary", label: "Nedēļa" }}>
      <ul className={LIST}>
        {runsOf(lessons).map((run, i) => {
          const o = openRun(run, day.date, schedule, due);
          const l = o.lesson;
          const room = l.roomNumber?.trim();
          const times = runTimes(bells, run);
          const state = isToday ? runState(bells, run, now) : null;
          return (
            <li key={i}>
              <button type="button" className={cn(ROW, "min-h-12 py-2")} onClick={() => onOpen(o)}>
                <span className="w-12 shrink-0 text-sm text-muted-foreground tabular-nums">
                  {times ? (
                    times[0]
                  ) : (
                    <>
                      {runNumbers(run)}
                      <span className="visually-hidden"> stunda</span>
                    </>
                  )}
                </span>
                <span className={cn("flex min-w-0 flex-1 items-baseline gap-2", state === "past" && "text-muted-foreground")}>
                  <SubjectDot name={l.classJournalName} />
                  <span className={cn("truncate", state === "past" ? "font-normal" : "font-semibold")}>{l.classJournalName}</span>
                  {state === "past" && <span className="visually-hidden">, beigusies</span>}
                  {l.isOnlyForCurrentWeek && <span className="shrink-0 text-sm text-muted-foreground">izmaiņa</span>}
                </span>
                {state === "current" && <Mark>tagad</Mark>}
                {o.test && <TestMark />}
                {room && (
                  <span className="shrink-0 text-sm text-muted-foreground">
                    <span className="visually-hidden">kabinets </span>
                    {room}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {!hasBells(bells) && (
        <Link to="/profile#zvani" className="mt-2 inline-block py-1 text-sm font-semibold text-primary hover:underline">
          Iestatīt zvanu laikus
        </Link>
      )}
    </Module>
  );
}

const NEW_GRADE_DAYS = 7;
const MAX_GRADES = 5;

/** Grades from the last week. */
export function Grades({ now }: { now: Date }) {
  useSubjectColors();
  const q = useSummary();
  const [, openGrade] = useGradeParam();

  return (
    <Module title="Jaunas atzīmes" action={{ to: "/grades", label: "Visas" }}>
      <Query q={q} lines={3}>
        {(data) => {
          const since = startOfDay(addDays(now, -NEW_GRADE_DAYS));
          const recent = (data?.evaluations ?? [])
            .filter((e) => !e.isNonAttendance && (e.isNew || parseDate(e.timeCreated) >= since))
            .sort((a, b) => parseDate(b.timeCreated).getTime() - parseDate(a.timeCreated).getTime());
          if (!recent.length) return <p className="py-3 text-muted-foreground">Pēdējās {NEW_GRADE_DAYS} dienās jaunu atzīmju nav.</p>;
          return (
            <>
              <ul className={LIST}>
                {recent.slice(0, MAX_GRADES).map((e) => (
                  <li key={e.id}>
                    <button type="button" className={ROW} onClick={() => openGrade(e.id)}>
                      <Grade value={e.value} test={e.lesson.isTest} label={e.disciplineName} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2 font-semibold">
                          <SubjectDot name={e.disciplineName ?? ""} />
                          <span className="truncate">{e.disciplineName}</span>
                        </span>
                        {e.lesson.type.name !== "Mācību stunda" && <span className="block text-sm text-muted-foreground">{e.lesson.type.name}</span>}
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
