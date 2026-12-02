import { Link } from "react-router-dom";
import { CalendarClock, CalendarX2, StickyNote, ThumbsDown, ThumbsUp } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { addDays, dayMonthShort, fmtNum, fullDate, isoDate, parseDate, plural, sameDay, startOfDay } from "../../lib/format";
import { useBells } from "../../lib/local";
import { useSubjectColors } from "../../lib/subjects";
import { Subject, SubjectDot } from "../../ui/Card";
import { Mark } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { Modal } from "../../ui/Modal";
import { Query } from "../../ui/States";
import { defaultPeriod, flatten, usePeriods, useStats } from "../attendance/data";
import { cap, isSchoolDay, plainText, weekdayAbbr } from "../diary/data";
import { DayExtras } from "../diary/DayExtras";
import { TestMark } from "../diary/Markers";
import { daysFrom, dayTimes, dayTitle, dueLabel, openRun, orderedLessons, runNumbers, runsOf, type DueTask } from "../diary/plan";
import type { DiaryDay, OpenLesson, TestScheduleDay } from "../diary/types";
import { ratingTotals, useRatings, useSelectedPeriod, useSummary } from "../grades/data";
import { useGradeParam } from "../grades/GradeSheet";
import { useFolderIds, useFolderMessages } from "../mail/queries";
import { LIST, Module, ROW } from "./Module";
import { changesIn, noteDays, workload, type UpcomingTest } from "./upcoming";

interface Plan {
  schedule?: TestScheduleDay[];
  due: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

/** Things out of the ordinary: unexcused absences, notes and behaviour entries, timetable changes. */
export function Notices({ days, from, schedule, due, onOpen, now }: Plan & { days: DiaryDay[]; from: Date }) {
  useSubjectColors();
  const periods = usePeriods();
  const period = periods.data && defaultPeriod(periods.data);
  const stats = useStats(period);
  const [modal, setModal] = useState<"absences" | DiaryDay | null>(null);

  const absences = stats.data ? flatten(stats.data).filter((a) => a.reason === "unjustified") : [];
  const notes = noteDays(days, now);
  const changes = changesIn(days, from);
  if (!absences.length && !notes.length && !changes.length) return null;
  const noteDay = modal && modal !== "absences" ? modal : null;

  return (
    <Module title="Ņem vērā">
      <ul className={LIST}>
        {changes.map(({ day, run }) => (
          <Notice
            key={`${day.date}${run[0].lessonNumber}`}
            icon={<CalendarClock />}
            title="Izmaiņa sarakstā"
            text={`${runNumbers(run)} stunda: ${run[0].classJournalName}${run[0].roomNumber?.trim() ? `, kab. ${run[0].roomNumber.trim()}` : ""}`}
            when={dueLabel(day.date, now)}
            onClick={() => onOpen(openRun(run, day.date, schedule, due))}
          />
        ))}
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

const MAX_TESTS = 5;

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

/** The next school day's lessons, to pack the bag by. Shown while today's lessons are still on. */
export function NextDay({ day, schedule, due, onOpen, now }: Plan & { day: DiaryDay }) {
  useSubjectColors();
  const bells = useBells();
  const span = dayTimes(bells, day);
  const lessons = orderedLessons(day);
  return (
    <Module title={dayTitle(day.date, now)} count={[plural(lessons.length, "stunda", "stundas"), span && span.join("–")].filter(Boolean).join(", ")}>
      <ul className="py-1">
        {runsOf(lessons).map((run, i) => {
          const o = openRun(run, day.date, schedule, due);
          const room = run[0].roomNumber?.trim();
          return (
            <li key={i}>
              <button type="button" className={cn(ROW, "min-h-10 py-1.5 pointer-coarse:min-h-11")} onClick={() => onOpen(o)}>
                <span className="w-12 shrink-0 text-sm text-muted-foreground tabular-nums">
                  {runNumbers(run)}
                  <span className="visually-hidden"> stunda</span>
                </span>
                <span className="flex min-w-0 flex-1 items-baseline gap-2">
                  <SubjectDot name={run[0].classJournalName} />
                  <span className="truncate font-medium">{run[0].classJournalName}</span>
                </span>
                {o.test && <TestMark />}
                {room && <span className="shrink-0 text-sm text-muted-foreground">{room}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </Module>
  );
}

const NEW_GRADE_DAYS = 7;
const MAX_GRADES = 5;

/** The average against the class and a week ago, then grades from the last week. */
export function Grades({ now }: { now: Date }) {
  useSubjectColors();
  const { selected } = useSelectedPeriod();
  const ratings = useRatings(selected);
  const total = ratingTotals(ratings.data);
  const weekAgo = isoDate(addDays(now, -NEW_GRADE_DAYS));
  const before = ratingTotals(useRatings(total && selected && weekAgo > selected.from ? { ...selected, to: weekAgo } : undefined).data);
  const q = useSummary();
  const [, openGrade] = useGradeParam();
  const moved = total && before ? Math.round((total.student - before.student) * 100) / 100 : null;

  return (
    <Module title="Atzīmes" action={{ to: "/grades", label: "Visas" }}>
      {total && (
        <div className="flex flex-wrap items-baseline gap-x-4 py-3 tabular-nums">
          <p className="flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight">{fmtNum(total.student, 2)}</span>
            <span className="text-muted-foreground">vidējā</span>
          </p>
          <p className="text-muted-foreground">klasē {fmtNum(total.klass, 2)}</p>
          {moved != null && (
            <p className={cn("ml-auto text-sm", moved > 0 ? "font-semibold text-grade-top" : moved < 0 ? "font-semibold text-grade-low" : "text-muted-foreground")}>
              {moved === 0 ? "nedēļā bez izmaiņām" : `${moved > 0 ? "+" : "−"}${fmtNum(Math.abs(moved), 2)} nedēļas laikā`}
            </p>
          )}
        </div>
      )}
      <Query q={q} lines={3}>
        {(data) => {
          const since = startOfDay(addDays(now, -NEW_GRADE_DAYS));
          const recent = (data?.evaluations ?? [])
            .filter((e) => !e.isNonAttendance && (e.isNew || parseDate(e.timeCreated) >= since))
            .sort((a, b) => parseDate(b.timeCreated).getTime() - parseDate(a.timeCreated).getTime());
          if (!recent.length) return <p className={cn("py-3 text-muted-foreground", total && "border-t")}>Pēdējās {NEW_GRADE_DAYS} dienās jaunu atzīmju nav.</p>;
          return (
            <>
              <ul className={cn(LIST, total && "border-t")}>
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

const MAX_MAIL = 3;

/** Unread mail. Nothing unread (or mail unavailable): nothing shown. */
export function Mail({ now }: { now: Date }) {
  const ids = useFolderIds("standardType_fmft_unread");
  const list = useFolderMessages("standardType_fmft_unread", ids.data?.length ? ids.data : undefined);
  if (!ids.data?.length) return null;
  return (
    <Module title="Pasts" count={plural(ids.data.length, "nelasīta vēstule", "nelasītas vēstules")} action={{ to: "/mail", label: "Iesūtne" }}>
      <ul className={LIST}>
        {(list.data?.pages[0] ?? []).slice(0, MAX_MAIL).map((m) => (
          <li key={m.id}>
            <Link to={`/mail/${m.id}`} className={cn(ROW, "no-underline")}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{m.subject || "(bez temata)"}</span>
                <span className="block truncate text-sm text-muted-foreground">{m.authorName?.replace(/\s*\(.*$/, "")}</span>
              </span>
              <span className="shrink-0 text-sm text-muted-foreground">{sameDay(parseDate(m.timeCreated), now) ? "šodien" : dayMonthShort(m.timeCreated)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Module>
  );
}

/** Lessons, tests and homework per day of the week in focus. */
export function Week({ days, next, schedule, due, now }: Omit<Plan, "onOpen"> & { days: DiaryDay[]; next: boolean }) {
  const bells = useBells();
  const rows = workload(days, schedule, due);
  if (!rows.some((r) => r.lessons)) return null;
  const monday = parseDate(days[0].date);
  return (
    <Module title={next ? "Nākamā nedēļa" : "Šī nedēļa"} action={{ to: next ? `/diary?week=${isoDate(monday)}` : "/diary", label: "Dienasgrāmata" }}>
      <table className="w-full text-[0.9375rem] tabular-nums">
        <caption className="visually-hidden">Slodze pa dienām</caption>
        <thead>
          <tr className="text-left text-sm text-muted-foreground [&>th]:py-2 [&>th]:font-medium">
            <th scope="col">Diena</th>
            <th scope="col">Stundas</th>
            <th scope="col" className="pl-3 text-right">
              Pārbaudes
            </th>
            <th scope="col" className="pl-3 text-right">
              Mājasdarbi
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ day, lessons, tests, homework }) => {
            const n = daysFrom(day.date, now);
            const span = dayTimes(bells, day);
            return (
              <tr key={day.date} className={cn("border-t [&>*]:py-2", n < 0 && "text-muted-foreground")}>
                <th scope="row" className="pr-3 text-left font-semibold whitespace-nowrap">
                  {n === 0 ? <Mark>{weekdayAbbr(parseDate(day.date))}</Mark> : weekdayAbbr(parseDate(day.date))} <span className="font-normal text-muted-foreground">{parseDate(day.date).getDate()}.</span>
                </th>
                {isSchoolDay(day) ? (
                  <td>
                    {lessons}
                    {span && <span className="ml-2 text-sm text-muted-foreground">{span.join("–")}</span>}
                  </td>
                ) : (
                  <td className="text-muted-foreground">brīvs</td>
                )}
                <td className={cn("text-right", tests > 0 && "font-semibold")}>{tests || <span className="text-muted-foreground">–</span>}</td>
                <td className={cn("text-right", homework > 0 && "font-semibold")}>{homework || <span className="text-muted-foreground">–</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Module>
  );
}
