import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { dayMonth, fullDate, parseDate, sameDay, startOfDay, time } from "../../lib/format";
import { lessonTimeLabel, useBells } from "../../lib/local";
import { useSubjectColors } from "../../lib/subjects";
import { SubjectDot } from "../../ui/Card";
import { Chevron, Mark } from "../../ui/Controls";
import { Grade, WeightBadge } from "../../ui/Grade";
import { Rich } from "../../ui/Rich";
import { Modal } from "../../ui/Modal";
import type { Attachment } from "../../lib/types";
import { useGradeParam, useGradePreload } from "../grades/GradeSheet";
import { AddEvent } from "../calendar/AddEvent";
import { homeworkEvent } from "../calendar/sync";
import { Answers } from "./Answers";
import { eventsOf, eventUrl, isNoLesson } from "./data";
import { eventSource } from "./LessonCard";
import { dueLabel } from "./plan";
import type { Evaluation, Modification, OpenLesson } from "./types";

const stamp = (iso: string) => `${dayMonth(iso)}, ${time(iso)}`;

function Block({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-semibold text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

const Quiet = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

/** `<Rich>` with bare web addresses made into links (teachers often paste them as plain text). */
function LinkedRich({ html, attachments }: { html?: string | null; attachments?: Attachment[] | null }) {
  return <Rich html={html && linkify(html)} attachments={attachments} />;
}

/** Splits on addresses, leaving out trailing punctuation. */
const URL_RE = /(https?:\/\/[^\s<>"]*[^\s<>"'.,;:!?)\]])/;

function linkify(html: string): string {
  if (!URL_RE.test(html)) return html;
  // A parsed document runs and loads nothing; Rich sanitizes the result.
  const doc = new DOMParser().parseFromString(html, "text/html");
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const nodes: Node[] = [];
  while (walker.nextNode()) if (!walker.currentNode.parentElement?.closest("a")) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const parts = (node.textContent ?? "").split(URL_RE);
    if (parts.length === 1) continue;
    // Odd parts are the captured addresses.
    node.parentNode?.replaceChild(
      parts.reduce((out, part, i) => {
        if (i % 2) out.appendChild(Object.assign(doc.createElement("a"), { href: part, textContent: part }));
        else out.append(part);
        return out;
      }, doc.createDocumentFragment()),
      node,
    );
  }
  return doc.body.innerHTML;
}

/**
 * Full detail of one lesson. Grades in it open the grade modal (`?g=`) on top, so the page that shows this must
 * also mount <GradeSheet />; closing the grade returns to the lesson.
 */
export function LessonSheet({ open, onClose }: { open: OpenLesson | null; onClose: () => void }) {
  useSubjectColors();
  const bells = useBells();
  if (!open) return null;
  const { lesson: l, to } = open;
  const n = l.lessonNumber;
  const double = n != null && to != null && to !== n;
  const times = n == null ? null : double ? (bells[n] && bells[to] ? `${bells[n][0]}–${bells[to][1]}` : null) : lessonTimeLabel(bells, n);
  const room = l.roomNumber?.trim();
  return (
    <Modal
      open
      onClose={onClose}
      title={
        isNoLesson(l.classJournalName) ? (
          "Stundas nav"
        ) : (
          <span className="inline-flex items-center gap-2.5">
            <SubjectDot name={l.classJournalName} size={12} />
            {l.classJournalName}
          </span>
        )
      }
      description={[fullDate(open.date), n != null && (double ? `${n}.–${to}. stunda` : `${n}. stunda`), times && times.replace("–", "\u2060–\u2060"), room && `kab. ${room}`].filter(Boolean).join(", ")}
    >
      <LessonDetail {...open} />
    </Modal>
  );
}

function LessonDetail({ lesson: l, date, test, scheduled, homework: hw }: OpenLesson) {
  const subjects = (l.lessonSubjects ?? []).filter((x) => x.value?.text || x.value?.attachments?.length);
  const homework = hw ?? l.homeTasks ?? [];
  const evaluations = l.evaluations ?? [];
  const tests = [...(scheduled ? [scheduled.description] : []), ...(l.scheduledTests ?? []).map((t) => t.description)].filter(
    (d, i, all) => (d.text || d.attachments?.length) && all.findIndex((x) => x.text === d.text) === i,
  );
  const events = eventsOf(l);
  const bells = useBells();

  const teachers = [...new Set([...subjects.map((x) => x.creation?.authorName), ...homework.map((h) => h.authorName), ...(scheduled?.discipline.teacherNames ?? [])].filter(Boolean))] as string[];
  const mods: Modification[] = [
    ...subjects.flatMap((x) => [x.lastModification ?? x.creation]),
    ...homework.map((h) => h.lastModification ?? { authorName: h.authorName, timeModified: h.timeCreated }),
    scheduled?.lastModification,
    l.lastModification,
  ].filter((m): m is Modification => !!m?.timeModified);
  const last = mods.sort((a, b) => parseDate(b.timeModified).getTime() - parseDate(a.timeModified).getTime())[0];

  return (
    <div className="grid gap-6">
      {l.isOnlyForCurrentWeek && <Quiet>Izmaiņa tikai šajā nedēļā</Quiet>}

      {test && (
        <Block title={<Mark>Pārbaudes darbs</Mark>}>
          {tests.length ? tests.map((t, i) => <LinkedRich key={i} html={t.text} attachments={t.attachments} />) : <Quiet>Šajā stundā ir pārbaudes darbs.</Quiet>}
        </Block>
      )}

      {evaluations.length > 0 && (
        <Block title={evaluations.length > 1 ? "Atzīmes" : "Atzīme"}>
          <ul className="-mx-2 grid gap-1">
            {evaluations.map((e) => (
              <li key={e.id}>
                <GradeRow e={e} />
              </li>
            ))}
          </ul>
        </Block>
      )}

      {homework.length > 0 && (
        <Block title="Mājasdarbs">
          <ul className="divide-y">
            {homework.map((h) => {
              const elsewhere = !sameDay(parseDate(h.lessonDate), parseDate(date)) || (h.lessonNumberInDiary != null && h.lessonNumberInDiary !== l.lessonNumber);
              return (
                <li key={h.id} className="grid gap-1 py-3 first:pt-0 last:pb-0">
                  {elsewhere && (
                    <p className="text-sm font-semibold">
                      Jāizdara {dueLabel(h.lessonDate)}
                      {h.lessonNumberInDiary != null && `, ${h.lessonNumberInDiary}. stundā`}
                    </p>
                  )}
                  <LinkedRich html={h.task?.text} attachments={h.task?.attachments} />
                  <Quiet>
                    Uzdeva {h.authorName}, {stamp(h.timeCreated)}
                  </Quiet>
                  {h.areAnswersEnabled && <Answers h={h} />}
                  {parseDate(h.lessonDate) >= startOfDay(new Date()) && (
                    <div className="mt-3 grid">
                      <AddEvent suggested={homeworkEvent(h, bells)} file="majasdarbs.ics" />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Block>
      )}

      {(subjects.length > 0 || !scheduled) && (
        <Block title="Tēma">{subjects.length ? subjects.map((x, i) => <LinkedRich key={i} html={x.value.text} attachments={x.value.attachments} />) : <Quiet>Tēma vēl nav ierakstīta.</Quiet>}</Block>
      )}

      {events.length > 0 && (
        <Block title="Uzdevumi citās vietnēs">
          <ul className="grid gap-3">
            {events.map((e, i) => {
              const href = eventUrl(e);
              return (
                <li key={i} className="grid gap-0.5">
                  <span className="text-sm font-semibold text-muted-foreground">{eventSource(e)}</span>
                  {href ? (
                    <a className="inline-flex items-start gap-1.5 font-semibold text-primary underline" href={href} target="_blank" rel="noopener noreferrer">
                      {e.name}
                      <ExternalLink aria-hidden size={16} className="mt-1 shrink-0" />
                      <span className="visually-hidden"> (atveras jaunā cilnē)</span>
                    </a>
                  ) : (
                    <span className="font-semibold">{e.name}</span>
                  )}
                  {e.timePeriod && (
                    <Quiet>
                      Pieejams {time(e.timePeriod.from)}–{time(e.timePeriod.to)}
                      {e.lastModification && `, uzdeva ${e.lastModification.authorName}`}
                    </Quiet>
                  )}
                </li>
              );
            })}
          </ul>
        </Block>
      )}

      {(teachers.length > 0 || last) && (
        <div className="border-t pt-3">
          {teachers.length > 0 && (
            <Quiet>{teachers.join(", ")}</Quiet>
          )}
          {last && (
            <Quiet>
              {/* Not the same name twice when the only teacher made the last change. */}
              Pēdējās izmaiņas: {teachers.length === 1 && teachers[0] === last.authorName ? "" : `${last.authorName}, `}
              {stamp(last.timeModified)}
            </Quiet>
          )}
        </div>
      )}
    </div>
  );
}

/** A grade opens its own modal on top; an absence mark has nothing more to show. */
function GradeRow({ e }: { e: Evaluation }) {
  const [, openGrade] = useGradeParam();
  const preload = useGradePreload();
  const body = (
    <>
      {e.isNonAttendance ? <span className="grid size-14 place-items-center text-xl font-bold text-muted-foreground">{e.value}</span> : <Grade value={e.value} test={e.lesson?.isTest} size="lg" />}
      <span className="grid flex-1">
        <span className="font-semibold">
          {e.isNonAttendance ? "Kavējums" : e.valueFullName || e.lesson?.type?.name || "Atzīme"}
          {e.editedEvaluation?.value && <span className="text-sm font-normal text-muted-foreground"> (labots, iepriekš {e.editedEvaluation.value})</span>}
        </span>
        <span className="text-sm text-muted-foreground">Ierakstīta {stamp(e.timeCreated)}</span>
      </span>
      {!e.isNonAttendance && e.isWeighted && <WeightBadge id={e.id} weighted />}
    </>
  );
  const cls = "flex w-full items-center gap-3 rounded-lg p-2 text-left";
  return e.isNonAttendance ? (
    <div className={cls}>{body}</div>
  ) : (
    <button type="button" className={`${cls} hover:bg-accent`} onClick={() => openGrade(e.id)} {...preload(e.id)}>
      {body}
      <span className="text-muted-foreground">
        <Chevron />
      </span>
    </button>
  );
}
