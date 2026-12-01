import type { ReactNode } from "react";
import { dayMonth, fullDate, parseDate, time } from "../../lib/format";
import { Grade } from "../../ui/Grade";
import { Mark } from "../../ui/Controls";
import { Rich } from "../../ui/Rich";
import { Sheet } from "../../ui/Sheet";
import { isNoLesson } from "./data";
import type { Lesson, Modification, ScheduledTest } from "./types";
import s from "./LessonSheet.module.css";

export interface OpenLesson {
  lesson: Lesson;
  date: string;
  test: boolean;
  scheduled?: ScheduledTest;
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

/** Full detail of one lesson in a sheet. */
export function LessonSheet({ open, onClose }: { open: OpenLesson | null; onClose: () => void }) {
  return (
    <Sheet open={!!open} onClose={onClose} title={open && !isNoLesson(open.lesson.classJournalName) ? open.lesson.classJournalName : "Stundas nav"}>
      {open && <LessonDetail {...open} />}
    </Sheet>
  );
}

function LessonDetail({ lesson: l, date, test, scheduled }: OpenLesson) {
  const subjects = (l.lessonSubjects ?? []).filter((x) => x.value?.text || x.value?.attachments?.length);
  const homework = l.homeTasks ?? [];
  const evaluations = l.evaluations ?? [];
  const tests = [...(scheduled ? [scheduled.description] : []), ...(l.scheduledTests ?? []).map((t) => t.description)].filter(
    (d, i, all) => (d.text || d.attachments?.length) && all.findIndex((x) => x.text === d.text) === i,
  );
  const events = (l.thirdPartyEvents ?? []).filter((e) => !e.isDeleted);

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
      <dl className={s.facts}>
        <div>
          <dt>Diena</dt>
          <dd>{fullDate(date)}</dd>
        </div>
        {l.lessonNumber != null && (
          <div>
            <dt>Stunda</dt>
            <dd>{l.lessonNumber}.</dd>
          </div>
        )}
        {l.roomNumber?.trim() && (
          <div>
            <dt>Kabinets</dt>
            <dd>{l.roomNumber}</dd>
          </div>
        )}
        {teachers.length > 0 && (
          <div>
            <dt>{teachers.length > 1 ? "Skolotāji" : "Skolotājs"}</dt>
            <dd>{teachers.join(", ")}</dd>
          </div>
        )}
      </dl>
      {l.isOnlyForCurrentWeek && <p className={s.note}>Šīs nedēļas izmaiņa stundu sarakstā.</p>}

      {test && (
        <Block title="Pārbaudes darbs">
          {tests.length ? tests.map((t, i) => <Rich key={i} html={t.text} attachments={t.attachments} />) : <p><Mark>Šajā stundā ir pārbaudes darbs.</Mark></p>}
        </Block>
      )}

      {evaluations.length > 0 && (
        <Block title={evaluations.length > 1 ? "Atzīmes" : "Atzīme"}>
          <ul className={s.grades}>
            {evaluations.map((e) => (
              <li key={e.id}>
                {e.isNonAttendance ? <span className={s.absent}>{e.value}</span> : <Grade value={e.value} test={e.lesson?.isTest} size="md" />}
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

      {(subjects.length > 0 || !scheduled) && (
        <Block title="Tēma">
          {subjects.length ? (
            subjects.map((x, i) => <Rich key={i} html={x.value.text} attachments={x.value.attachments} className={s.rich} />)
          ) : (
            <p className={s.muted}>Tēma vēl nav ierakstīta.</p>
          )}
        </Block>
      )}

      {homework.length > 0 && (
        <Block title="Mājasdarbs">
          {homework.map((h) => (
            <div key={h.id} className={s.rich}>
              <Rich html={h.task?.text} attachments={h.task?.attachments} />
              <p className={s.muted}>
                Uzdeva {h.authorName}, {stamp(h.timeCreated)}
              </p>
            </div>
          ))}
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
