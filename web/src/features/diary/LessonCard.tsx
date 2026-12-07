import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { parseDate, sameDay, time } from "../../lib/format";
import { subjectStyle } from "../../lib/subjects";
import { Mark } from "../../ui/Controls";
import { eventsOf, plainText, topicText } from "./data";
import { Markers } from "./Markers";
import { dueLabel, duration, minOf, tintOf, toMin, type LessonState } from "./plan";
import type { HomeTask, OpenLesson, ThirdPartyEvent } from "./types";

interface Props {
  o: OpenLesson;
  times: [string, string] | null;
  state: LessonState | null;
  /** Show the lesson's times inside the card (when no time column sits beside it). */
  showTime?: boolean;
  onOpen: (o: OpenLesson) => void;
  now: Date;
  className?: string;
  /** Fixed-height cell: one line per part, no labels, and whatever doesn't fit is cut off. */
  compact?: boolean;
}

/** Text of each homework task, saying when it's due if that isn't this lesson. */
export function homeworkLines(o: OpenLesson, now: Date): string[] {
  return (o.homework ?? []).map((h: HomeTask) => {
    const text = plainText(h.task?.text) || (h.task?.attachments?.length ? "Uzdevums pielikumā." : "");
    const here = sameDay(parseDate(h.lessonDate), parseDate(o.date)) && (h.lessonNumberInDiary == null || h.lessonNumberInDiary === o.lesson.lessonNumber);
    return here ? text : `Uz ${dueLabel(h.lessonDate, now)}: ${text}`;
  }).filter(Boolean);
}

/** How many distinct files are attached to the lesson's topic, homework or test. */
export function fileCount(o: OpenLesson): number {
  const l = o.lesson;
  const all = [
    ...(l.lessonSubjects ?? []).flatMap((x) => x.value?.attachments ?? []),
    ...(o.homework ?? l.homeTasks ?? []).flatMap((h) => h.task?.attachments ?? []),
    ...(o.scheduled?.description.attachments ?? []),
    ...(l.scheduledTests ?? []).flatMap((t) => t.description?.attachments ?? []),
  ];
  return new Set(all.map((a) => a.id)).size;
}

/** The test's description, when this lesson is a test. */
export const testText = (o: OpenLesson) => (o.test ? plainText(o.scheduled?.description.text ?? o.lesson.scheduledTests?.[0]?.description?.text) : "");

function Part({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="block">
      <span className="block text-[0.8125rem] font-semibold text-muted-foreground">{label}</span>
      <span className="block text-[0.9375rem] leading-snug wrap-anywhere">{children}</span>
    </span>
  );
}

/** Who runs an outside assignment, for its label: "uzdevumi.lv". */
export const eventSource = (e: ThirdPartyEvent) => e.applicationName || (typeof e.applicationId === "string" ? e.applicationId : "") || "Cita vietne";

/** "Klases darbs: … (13:35–13:55)" */
export const eventText = (e: ThirdPartyEvent) => (e.timePeriod ? `${e.name} (${time(e.timePeriod.from)}–${time(e.timePeriod.to)})` : e.name);

/** A compact card's part: a short label and its text on one line. */
function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="truncate">
      <span className="mr-1 text-[0.8125rem] font-semibold text-muted-foreground">{label}</span>
      {children}
    </span>
  );
}

/** One lesson with everything about it written out: topic, homework and test in full. Opens the lesson modal. */
export function LessonCard({ o, times, state, showTime, onOpen, now, className, compact }: Props) {
  const l = o.lesson;
  const room = l.roomNumber?.trim();
  const topic = topicText(l);
  const homework = homeworkLines(o, now);
  const test = testText(o);
  const events = eventsOf(l);
  const meta = [showTime && times && `${times[0]}–${times[1]}`, room && `kab. ${room}`, l.isOnlyForCurrentWeek && "izmaiņa"].filter(Boolean).join(", ");
  if (compact)
    return (
      <button
        type="button"
        style={subjectStyle(l.classJournalName)}
        className={cn("flex w-full flex-col gap-0.5 overflow-hidden rounded-xl text-left text-sm leading-snug", tintOf(state), className)}
        onClick={() => onOpen(o)}
      >
        <span className="flex min-w-0 shrink-0 items-start gap-2">
          <span className={cn("min-w-0 flex-1 truncate text-[0.9375rem] font-semibold", state === "past" && "text-muted-foreground")}>
            {l.classJournalName}
            {meta && <span className="ml-1.5 text-[0.8125rem] font-normal text-muted-foreground tabular-nums">{meta}</span>}
          </span>
          <Markers subject={l.classJournalName} homework={0} test={o.test} files={fileCount(o)} evaluations={l.evaluations ?? []} />
        </span>
        {state === "current" && times && (
          <span className="shrink-0 truncate">
            <Mark>Tagad, vēl {duration(toMin(times[1]) - minOf(now))}</Mark>
          </span>
        )}
        {state === "past" && <span className="visually-hidden">Beigusies.</span>}
        {test && <Line label="PD">{test}</Line>}
        {topic && <span className="truncate text-muted-foreground">{topic}</span>}
        {homework.length > 0 && <Line label="MD">{homework.join(" · ")}</Line>}
        {events.map((e, i) => (
          <Line key={i} label={eventSource(e)}>
            {eventText(e)}
          </Line>
        ))}
      </button>
    );
  return (
    <button type="button" style={subjectStyle(l.classJournalName)} className={cn("block w-full rounded-xl px-3.5 py-3 text-left", tintOf(state), className)} onClick={() => onOpen(o)}>
      <span className="grid gap-2">
        <span className="flex items-start gap-2">
          <span className="grid min-w-0 flex-1 gap-0.5">
            <span className={cn("text-[1.0625rem] leading-snug font-semibold wrap-anywhere", state === "past" && "text-muted-foreground")}>{l.classJournalName}</span>
            {meta && <span className="text-sm text-muted-foreground tabular-nums">{meta}</span>}
          </span>
          <Markers subject={l.classJournalName} homework={0} test={o.test} files={fileCount(o)} evaluations={l.evaluations ?? []} />
        </span>
        {state === "current" && times && (
          <span className="text-sm">
            <Mark>Tagad, vēl {duration(toMin(times[1]) - minOf(now))}</Mark>
          </span>
        )}
        {state === "past" && <span className="visually-hidden">Beigusies.</span>}
        {test && <Part label="Pārbaudes darbs">{test}</Part>}
        {topic && <Part label="Tēma">{topic}</Part>}
        {homework.length > 0 && (
          <Part label="Mājasdarbs">
            {homework.map((h, i) => (
              <span key={i} className="block not-first:mt-1">
                {h}
              </span>
            ))}
          </Part>
        )}
        {events.map((e, i) => (
          <Part key={i} label={eventSource(e)}>
            {eventText(e)}
          </Part>
        ))}
      </span>
    </button>
  );
}
