import { Link } from "react-router-dom";
import { CalendarX2, StickyNote, ThumbsDown, ThumbsUp } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { addDays, dayMonthShort, fullDate, parseDate, plural, sameDay, startOfDay } from "../../lib/format";
import { useBells, useGradesSeen } from "../../lib/local";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Subject, SubjectDot } from "../../ui/Card";
import { Button, Chevron, Mark } from "../../ui/Controls";
import { Grade, WeightBadge } from "../../ui/Grade";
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
import { LIST, Module, ROW, ShowMore } from "./Module";
import { noteDays, type UpcomingTest } from "./upcoming";

interface Plan {
  schedule?: TestScheduleDay[];
  due: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

const NOTICE_DAYS = 6;

/** Out of the ordinary in the last week: unexcused absences, notes and behaviour entries. */
export function Notices({ days, now, within = NOTICE_DAYS }: { days: DiaryDay[]; now: Date; /** How many days back. */ within?: number }) {
  useSubjectColors();
  const periods = usePeriods();
  const period = periods.data && defaultPeriod(periods.data);
  const stats = useStats(period);
  const [modal, setModal] = useState<"absences" | DiaryDay | null>(null);

  const absences = stats.data ? flatten(stats.data).filter((a) => a.reason === "unjustified" && daysFrom(a.date, now) >= -within) : [];
  const notes = noteDays(days, now, within);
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

export function Tests({ tests, onOpen, now, variant = "list", max = MAX_TESTS }: { tests: UpcomingTest[]; onOpen: (o: OpenLesson) => void; now: Date; /** list: with the topic; compact: one line each. */ variant?: "list" | "compact"; max?: number }) {
  useSubjectColors();
  const [all, setAll] = useState(false);
  if (!tests.length) return null;
  const compact = variant === "compact";
  return (
    <Module title="Pārbaudes darbi" collapsible count={<TestsCount tests={tests} now={now} />} action={{ to: "/tests", label: "Visi" }}>
      <ul className={LIST}>
        {(all ? tests : tests.slice(0, max)).map((t) => (
          <li key={`${t.date}${t.subject}${t.lessonNumber}`}>
            <button type="button" className={cn(ROW, compact ? "min-h-12 py-2" : "items-start")} onClick={() => onOpen(t.open)}>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2 font-semibold">
                  <SubjectDot name={t.subject} />
                  <span>{t.subject}</span>
                </span>
                {t.topic && !compact && <span className="line-clamp-2 text-[0.9375rem] leading-snug text-muted-foreground">{t.topic}</span>}
              </span>
              <span className="shrink-0 text-right text-sm text-muted-foreground">
                <span className="block font-semibold text-foreground">{daysFrom(t.date, now) <= 2 ? <Mark>{countdown(t.date, now)}</Mark> : countdown(t.date, now)}</span>
                {daysFrom(t.date, now) > 2 && !compact && (
                  <span className="block">
                    {weekdayAbbr(parseDate(t.date))}, {dayMonthShort(t.date)}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {tests.length > max && <ShowMore open={all} onToggle={() => setAll(!all)} label={`Rādīt visus ${tests.length}`} />}
    </Module>
  );
}

/** "2, tuvākais rīt": how many and when the first one is, which is all a folded heading shows. */
function TestsCount({ tests, now }: { tests: UpcomingTest[]; now: Date }) {
  const first = countdown(tests[0].date, now);
  return (
    <>
      {tests.length}, <span className="@max-[22rem]:hidden">tuvākais </span>{daysFrom(tests[0].date, now) <= 2 ? <Mark>{first}</Mark> : first}
    </>
  );
}

/**
 * A school day as a table: number and times, subject and room, then the topic and homework written out in full.
 * Phones get the diary's day view instead (a table that wide doesn't fit). Every lesson is its own row.
 */
export function Day({ day, schedule, due, onOpen, now, onPrev, onNext, variant = "table" }: Plan & { day: DiaryDay; onPrev?: () => void; onNext?: () => void; /** table: written out in full on wide screens (phones get the timeline); timeline: the diary's day view; compact: one line a lesson. */ variant?: "table" | "timeline" | "compact" }) {
  useSubjectColors();
  const bells = useBells();
  const wide = useMedia("(min-width: 900px)");
  const span = dayTimes(bells, day);
  const lessons = orderedLessons(day);
  const isToday = sameDay(parseDate(day.date), now);
  return (
    <Module title={dayTitle(day.date, now)} count={span ? span.join("–") : plural(lessons.length, "stunda", "stundas")} nav={
        <>
          <Button variant="icon" className="relative size-9 after:absolute after:-inset-1" aria-label="Iepriekšējā mācību diena" disabled={!onPrev} onClick={onPrev}>
            <Chevron dir="left" />
          </Button>
          <Button variant="icon" className="relative size-9 after:absolute after:-inset-1" aria-label="Nākamā mācību diena" disabled={!onNext} onClick={onNext}>
            <Chevron />
          </Button>
        </>
      }
      action={{ to: "/diary", label: "Nedēļa" }}
    >
      {variant === "compact" ? (
        <CompactDay day={day} schedule={schedule} due={due} onOpen={onOpen} now={now} />
      ) : !wide || variant === "timeline" ? (
        <div className="pt-3">
          <DayLessons day={day} schedule={schedule} due={due} onOpen={onOpen} now={now} />
        </div>
      ) : (
        <table className="w-full table-fixed border-collapse text-left">
          <caption className="sr-only">{fullDate(day.date)}: stundas</caption>
          <colgroup>
            <col className="w-28" />
            <col className="w-[24%]" />
            <col />
            <col />
          </colgroup>
          <thead>
            <tr className="text-sm text-muted-foreground">
              <th scope="col" className="py-2 pr-3 pl-2 font-medium">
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
                        <span className="block text-sm whitespace-nowrap">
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
                      <span className="block text-sm whitespace-nowrap text-muted-foreground">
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
                      {(l.evaluations ?? []).map((e) => (e.isNonAttendance ? <span key={e.id}>{e.value}</span> : <Grade key={e.id} value={e.value} test={e.lesson?.isTest} size="sm" label={l.classJournalName} id={e.id} weighted={e.isWeighted} />))}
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
export function Grades({ now, variant = "list", max = MAX_GRADES }: { now: Date; /** list: with what it was for; compact: one line; chips: just the grades. */ variant?: "list" | "compact" | "chips"; max?: number }) {
  useSubjectColors();
  const q = useSummary();
  const [, openGrade] = useGradeParam();
  const preload = useGradePreload();
  const [expanded, setExpanded] = useState(false);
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
          const recent = all.slice(0, Math.max(fresh, MIN_GRADES, max));
          if (!recent.length) return <p className="py-3 text-muted-foreground">Šajā periodā atzīmju vēl nav.</p>;
          if (variant === "chips")
            return (
              <ul className="flex flex-wrap gap-2 pt-3">
                {all.slice(0, max).map((e) => (
                  <li key={e.id}>
                    <button type="button" style={subjectStyle(e.disciplineName ?? "")} title={`${e.disciplineName}, ${dayMonthShort(e.timeCreated)}`} className={cn("flex min-h-11 items-center gap-2 rounded-xl py-1.5 pr-3 pl-1.5 ring-1 ring-border hover:bg-accent", e.isNew && "ring-2 ring-urgent")} onClick={() => openGrade(e.id)} {...preload(e.id)}>
                      <Grade value={e.value} test={e.lesson.isTest} label={e.disciplineName} size="sm" id={e.id} weighted={e.isWeighted} />
                      <span aria-hidden className="size-2 shrink-0 rounded-full bg-(--subj)" />
                      <span className="max-w-32 truncate text-sm font-medium">{e.disciplineName}</span>
                    </button>
                  </li>
                ))}
              </ul>
            );
          return (
            <>
              <ul className={LIST}>
                {(expanded ? recent : recent.slice(0, max)).map((e) => (
                  <li key={e.id}>
                    <button type="button" className={cn(ROW, variant === "compact" && "min-h-12 py-1.5")} onClick={() => openGrade(e.id)} {...preload(e.id)}>
                      <Grade value={e.value} test={e.lesson.isTest} label={e.disciplineName} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2 font-semibold">
                          <SubjectDot name={e.disciplineName ?? ""} />
                          <span className="truncate">{e.disciplineName}</span>
                        </span>
                        {variant !== "compact" && <GradeFor e={e} />}
                      </span>
                      {e.isWeighted && <WeightBadge id={e.id} weighted />}
                      <span className="shrink-0 text-sm text-muted-foreground">{e.isNew ? <Mark>jauna</Mark> : sameDay(parseDate(e.timeCreated), now) ? "šodien" : dayMonthShort(e.timeCreated)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {recent.length > max && <ShowMore open={expanded} onToggle={() => setExpanded(!expanded)} label={`Rādīt vēl ${plural(recent.length - max, "atzīmi", "atzīmes")}`} />}
            </>
          );
        }}
      </Query>
    </Module>
  );
}

/** One line a lesson: number and start time, subject, room; the one on now outlined. */
function CompactDay({ day, schedule, due, onOpen, now }: Plan & { day: DiaryDay }) {
  const bells = useBells();
  const isToday = sameDay(parseDate(day.date), now);
  const lessons = orderedLessons(day);
  if (!lessons.length) return <p className="py-3 text-muted-foreground">Stundu nav.</p>;
  return (
    <ol className={cn(LIST, "pt-1")}>
      {withGaps(singles(lessons)).map((run, i) => {
        if (typeof run === "number")
          return (
            <li key={`gap-${run}`} className="flex min-h-10 items-center gap-3 px-0 text-sm text-muted-foreground tabular-nums">
              <span className="w-6 text-right font-bold">{run}.</span>
              <span className="w-12">{bells[run]?.[0]}</span>
              <span className="visually-hidden">brīva</span>
            </li>
          );
        const o = openRun(run, day.date, schedule, due);
        const l = o.lesson;
        const times = runTimes(bells, run);
        const state = isToday ? runState(bells, run, now) : null;
        const room = l.roomNumber?.trim();
        return (
          <li key={i}>
            <button type="button" style={subjectStyle(l.classJournalName)} className={cn("-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 text-left tabular-nums hover:bg-accent", state === "current" && "bg-[color-mix(in_srgb,var(--subj)_16%,var(--sheet))] outline-2 -outline-offset-2 outline-foreground", state === "past" && "text-muted-foreground")} onClick={() => onOpen(o)}>
              <span className="w-6 shrink-0 text-right font-bold">{runNumbers(run)}</span>
              <span className="w-12 shrink-0 text-sm text-muted-foreground">{times?.[0]}</span>
              <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-(--subj)" />
              <span className={cn("min-w-0 flex-1 truncate", state !== "past" && "font-semibold")}>{l.classJournalName}</span>
              {o.test && <TestMark />}
              {state === "current" && <Mark>tagad</Mark>}
              {room && <span className="shrink-0 text-sm text-muted-foreground">{room}</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
