import type { ReactNode } from "react";
import { dayMonth, fullDate, parseDate, sameDay, time } from "../../lib/format";
import { lessonTimeLabel, useBells } from "../../lib/local";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Mark } from "../../ui/Controls";
import { Grade } from "../../ui/Grade";
import { Rich } from "../../ui/Rich";
import { Sheet } from "../../ui/Sheet";
import { isNoLesson } from "./data";
import { dueLabel } from "./plan";
import type { HomeTask, Lesson, Modification, ScheduledTest } from "./types";
import s from "./LessonSheet.module.css";

export interface OpenLesson {
  lesson: Lesson;
  date: string;
  test: boolean;
  scheduled?: ScheduledTest;
  /** Homework due for (or given in) this lesson; defaults to the lesson's own homeTasks. */
  homework?: HomeTask[];
  /** Last lesson number when `lesson` stands for a double period (see mergeRun). */
  to?: number;
}

const stamp = (iso: string) => `${dayMonth(iso)}, ${time(iso)}`;

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={s.block}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

/** Full detail of one lesson in a sheet, under a band in the subject's colour. */
export function LessonSheet({ open, onClose }: { open: OpenLesson | null; onClose: () => void }) {
  useSubjectColors();
  const name = open && !isNoLesson(open.lesson.classJournalName) ? open.lesson.classJournalName : null;
  return (
    <Sheet
      open={!!open}
      onClose={onClose}
      title={
        name ? (
          <span className={s.title} style={subjectStyle(name)}>
            <span className={s.dot} aria-hidden />
            {name}
          </span>
        ) : (
          "Stundas nav"
        )
      }
    >
      {open && <LessonDetail {...open} />}
    </Sheet>
  );
}

function LessonDetail({ lesson: l, date, test, scheduled, homework: hw, to }: OpenLesson) {
  const bells = useBells();
  const subjects = (l.lessonSubjects ?? []).filter((x) => x.value?.text || x.value?.attachments?.length);
  const homework = hw ?? l.homeTasks ?? [];
  const evaluations = l.evaluations ?? [];
  const tests = [...(scheduled ? [scheduled.description] : []), ...(l.scheduledTests ?? []).map((t) => t.description)].filter(
    (d, i, all) => (d.text || d.attachments?.length) && all.findIndex((x) => x.text === d.text) === i,
  );
  const events = (l.thirdPartyEvents ?? []).filter((e) => !e.isDeleted);
  const n = l.lessonNumber;
  const double = n != null && to != null && to !== n;
  const times = n == null ? null : double ? (bells[n] && bells[to] ? `${bells[n][0]}–${bells[to][1]}` : null) : lessonTimeLabel(bells, n);
  const room = l.roomNumber?.trim();

  const teachers = [...new Set([...subjects.map((x) => x.creation?.authorName), ...homework.map((h) => h.authorName), ...(scheduled?.discipline.teacherNames ?? [])].filter(Boolean))] as string[];
  const mods: Modification[] = [
    ...subjects.flatMap((x) => [x.lastModification ?? x.creation]),
    ...homework.map((h) => h.lastModification ?? { authorName: h.authorName, timeModified: h.timeCreated }),
    scheduled?.lastModification,
    l.lastModification,
  ].filter((m): m is Modification => !!m?.timeModified);
  const last = mods.sort((a, b) => parseDate(b.timeModified).getTime() - parseDate(a.timeModified).getTime())[0];

  return (
    <div className={s.detail}>
      <div className={s.band} style={isNoLesson(l.classJournalName) ? undefined : subjectStyle(l.classJournalName)}>
        <p className={s.when}>{fullDate(date)}</p>
        <p className={s.facts}>
          {n != null && <span>{double ? `${n}.–${to}. stunda` : `${n}. stunda`}</span>}
          {times && <span className="tnum">{times}</span>}
          {room && <span>kab. {room}</span>}
        </p>
        {(test || l.isOnlyForCurrentWeek) && (
          <p className={s.badges}>
            {test && <Mark>Pārbaudes darbs</Mark>}
            {l.isOnlyForCurrentWeek && <span className={s.change}>Šīs nedēļas izmaiņa</span>}
          </p>
        )}
        {teachers.length > 0 && <p className={s.teacher}>{teachers.join(", ")}</p>}
      </div>

      {evaluations.length > 0 && (
        <Block title={evaluations.length > 1 ? "Atzīmes" : "Atzīme"}>
          <ul className={s.grades}>
            {evaluations.map((e) => (
              <li key={e.id}>
                {e.isNonAttendance ? <span className={s.absent}>{e.value}</span> : <Grade value={e.value} test={e.lesson?.isTest} size="lg" />}
                <span>
                  <span className={s.gradeName}>
                    {e.isNonAttendance ? "Kavējums" : e.valueFullName || e.lesson?.type?.name || "Atzīme"}
                    {e.editedEvaluation?.value && <span className={s.muted}> (labots, iepriekš {e.editedEvaluation.value})</span>}
                  </span>
                  <span className={s.muted}>Ierakstīta {stamp(e.timeCreated)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {test && (
        <Block title="Pārbaudes darbs">
          {tests.length ? tests.map((t, i) => <Rich key={i} html={t.text} attachments={t.attachments} />) : <p className={s.muted}>Šajā stundā ir pārbaudes darbs.</p>}
        </Block>
      )}

      {homework.length > 0 && (
        <Block title="Mājasdarbs">
          {homework.map((h) => {
            const elsewhere = !sameDay(parseDate(h.lessonDate), parseDate(date)) || (h.lessonNumberInDiary != null && h.lessonNumberInDiary !== l.lessonNumber);
            return (
              <div key={h.id} className={s.rich}>
                {elsewhere && (
                  <p className={s.due}>
                    Jāizdara {dueLabel(h.lessonDate)}
                    {h.lessonNumberInDiary != null && `, ${h.lessonNumberInDiary}. stundā`}
                  </p>
                )}
                <Rich html={h.task?.text} attachments={h.task?.attachments} />
                <p className={s.muted}>
                  Uzdeva {h.authorName}, {stamp(h.timeCreated)}
                </p>
              </div>
            );
          })}
        </Block>
      )}

      {(subjects.length > 0 || !scheduled) && (
        <Block title="Tēma">
          {subjects.length ? (
            subjects.map((x, i) => <Rich key={i} html={x.value.text} attachments={x.value.attachments} className={s.rich} />)
          ) : (
            <p className={s.muted}>Tēma vēl nav ierakstīta.</p>
          )}
        </Block>
      )}

      {events.length > 0 && (
        <Block title="Uzdevumi citās vietnēs">
          <ul className={s.links}>
            {events.map((e, i) => (
              <li key={i}>{e.url ? <a href={e.url} target="_blank" rel="noopener noreferrer">{e.name}</a> : e.name}</li>
            ))}
          </ul>
        </Block>
      )}

      {last && (
        <p className={s.footer}>
          Pēdējās izmaiņas: {last.authorName}, {stamp(last.timeModified)}
        </p>
      )}
    </div>
  );
}
