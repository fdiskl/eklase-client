import { useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { parseDate, sameDay, time } from "../../lib/format";
import { subjectStyle } from "../../lib/subjects";
import { SubjectIcon } from "../../ui/Card";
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
  /** Cut each part (test, topic, homework) to a few lines with an ellipsis, so the card stays short. */
  clamp?: boolean;
  /**
   * The card has a fixed height (the diary's fit-to-window week): show what fits in whole lines, cut the last part
   * that fits partly at a line with an ellipsis, and leave out the parts after it.
   */
  fit?: boolean;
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

function Part({ label, children, lines }: { label: string; children: ReactNode; lines?: number }) {
  return (
    <span data-part className="block min-w-0">
      <span className="block truncate text-[0.8125rem] font-semibold text-muted-foreground">{label}</span>
      <span data-text className={cn("block text-[0.9375rem] leading-snug wrap-anywhere", lines && "overflow-hidden")} style={lines ? { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: lines } : undefined}>
        {children}
      </span>
    </span>
  );
}

/** Who runs an outside assignment, for its label: "uzdevumi.lv". */
export const eventSource = (e: ThirdPartyEvent) => e.applicationName || (typeof e.applicationId === "string" ? e.applicationId : "") || "Cita vietne";

/** "Klases darbs: … (13:35–13:55)" */
export const eventText = (e: ThirdPartyEvent) => (e.timePeriod ? `${e.name} (${time(e.timePeriod.from)}–${time(e.timePeriod.to)})` : e.name);

/** One lesson with everything about it written out: topic, homework and test in full. Opens the lesson modal. */
/**
 * Fit a fixed-height card's contents into it in whole lines (see `fit`). Works on the DOM: React leaves these styles
 * alone, and the card's contents are remounted when `fit` turns off. In order, the subject name (`data-fit="text"`),
 * the room line (`data-fit="line"`, all or nothing) and each part (`data-part` with its `data-text`): everything up
 * to the first that doesn't fit stays, that one is cut at a whole line (or left out), the rest are left out.
 */
function fitParts(card: HTMLElement) {
  const units = [...card.querySelectorAll<HTMLElement>("[data-fit], [data-part]")];
  const textOf = (u: HTMLElement) => (u.dataset.fit === "text" ? u : u.dataset.fit === "line" ? null : u.querySelector<HTMLElement>("[data-text]"));
  const unclamp = (t: HTMLElement) => Object.assign(t.style, { display: "", overflow: "", webkitLineClamp: "", webkitBoxOrient: "" });
  for (const u of units) {
    u.style.visibility = "";
    if (u.dataset.fit !== "text") u.style.display = "";
    const t = textOf(u);
    if (t) unclamp(t);
  }
  const bottom = card.getBoundingClientRect().bottom - parseFloat(getComputedStyle(card).paddingBottom);
  let full = false;
  for (const u of units) {
    // The name keeps its place (and its line-clamp from CSS); the others are taken out of the flow.
    const hide = () => (u.dataset.fit === "text" ? (u.style.visibility = "hidden") : (u.style.display = "none"));
    if (full) {
      hide();
      continue;
    }
    if (u.getBoundingClientRect().bottom <= bottom + 0.5) continue;
    full = true;
    const t = textOf(u);
    if (!t) {
      hide();
      continue;
    }
    const cs = getComputedStyle(t);
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.375;
    const lines = Math.min(Math.floor((bottom - t.getBoundingClientRect().top) / lh + 0.05), u.dataset.fit === "text" ? 2 : Infinity);
    if (lines < 1) hide();
    else Object.assign(t.style, { display: "-webkit-box", overflow: "hidden", webkitLineClamp: String(lines), webkitBoxOrient: "vertical" });
  }
}

export function LessonCard({ o, times, state, showTime, onOpen, now, className, clamp, fit }: Props) {
  const ref = useRef<HTMLButtonElement>(null);
  // Refit after every render (the text may have changed) and whenever the card's size changes.
  useLayoutEffect(() => {
    const card = ref.current;
    if (!card || !fit) return;
    fitParts(card);
    const ro = new ResizeObserver(() => fitParts(card));
    ro.observe(card);
    return () => ro.disconnect();
  });
  const l = o.lesson;
  const room = l.roomNumber?.trim();
  const topic = topicText(l);
  const homework = homeworkLines(o, now);
  const test = testText(o);
  const events = eventsOf(l);
  const files = fileCount(o);
  const marked = o.test || files > 0 || !!l.evaluations?.length;
  const meta = [showTime && times && `${times[0]}–${times[1]}`, room && `kab. ${room}`, l.isOnlyForCurrentWeek && "izmaiņa"].filter(Boolean).join(", ");
  return (
    <button ref={ref} type="button" style={subjectStyle(l.classJournalName)} className={cn("block w-full min-w-0 overflow-hidden rounded-xl px-3.5 py-3 text-left", fit && "@container/lesson", tintOf(state), className)} onClick={() => onOpen(o)}>
      {/* Keyed by `fit`: leaving fit mode starts from fresh elements, without the styles fitParts set. */}
      <span key={fit ? "fit" : "flow"} className="grid gap-2">
        {/* Where the markers would leave the name no room they go under it (in a fixed-height card, under one line of it). */}
        <span className={cn("flex items-start gap-2", fit ? "@max-[9rem]:flex-col @max-[9rem]:items-stretch @max-[9rem]:gap-0.5" : "flex-wrap gap-y-1 [&>:last-child:not(:first-child)]:ml-auto")}>
          <span className={cn("grid min-w-0 flex-1 gap-0.5", fit ? "@max-[9rem]:flex-none" : "min-w-[min(100%,6.5rem)]")}>
            <span data-fit={fit ? "text" : undefined} className={cn("text-[1.0625rem] leading-snug font-semibold text-balance wrap-anywhere", fit && "line-clamp-2 text-base leading-tight @max-[9rem]:text-sm @max-[9rem]:leading-tight", fit && marked && "@max-[9rem]:line-clamp-1 @max-[9rem]:break-all", clamp && "line-clamp-3", state === "past" && "text-muted-foreground")}><SubjectIcon name={l.classJournalName} />{l.classJournalName}</span>
            {meta && <span data-fit={fit ? "line" : undefined} className={cn("text-sm text-muted-foreground tabular-nums", fit && "truncate", fit && marked && "@max-[9rem]:hidden")}>{meta}</span>}
          </span>
          <Markers subject={l.classJournalName} homework={0} test={o.test} files={files} evaluations={l.evaluations ?? []} compact={fit} />
        </span>
        {state === "current" && times && (
          <span data-fit={fit ? "line" : undefined} className="text-sm">
            <Mark>Tagad, vēl {duration(toMin(times[1]) - minOf(now))}</Mark>
          </span>
        )}
        {state === "past" && <span className="visually-hidden">Beigusies.</span>}
        {test && (
          <Part label="Pārbaudes darbs" lines={clamp ? 2 : undefined}>
            {test}
          </Part>
        )}
        {topic && (
          <Part label="Tēma" lines={clamp ? 3 : undefined}>
            {topic}
          </Part>
        )}
        {homework.length > 0 && (
          <Part label="Mājasdarbs" lines={clamp ? 3 : undefined}>
            {clamp || fit
              ? homework.join(" · ")
              : homework.map((h, i) => (
                  <span key={i} className="block not-first:mt-1">
                    {h}
                  </span>
                ))}
          </Part>
        )}
        {events.map((e, i) => (
          <Part key={i} label={eventSource(e)} lines={clamp ? 2 : undefined}>
            {eventText(e)}
          </Part>
        ))}
      </span>
    </button>
  );
}
