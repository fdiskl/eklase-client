import { BookOpen, CalendarDays, Clock, PenLine } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { addDays, dayMonthShort, fullDate, isoDate, parseDate, plural, sameDay, startOfWeek, time } from "../../../lib/format";
import { useBells, useHomeworkDone } from "../../../lib/local";
import { subjectStyle, useSubjectColors } from "../../../lib/subjects";
import { SubjectDot } from "../../../ui/Card";
import { Mark } from "../../../ui/Controls";
import { isTestLesson, scheduledTestFor, weekdayAbbr } from "../../diary/data";
import { dayTimes, duration, minOf, orderedLessons, toMin, useNow } from "../../diary/plan";
import type { DiaryDay } from "../../diary/types";
import type { BlockDef, BlockProps } from "../layout/types";
import { useToday } from "../layout/context";
import { LIST, Module, ROW } from "../Module";
import { Nothing } from "./shared";

// ---------------------------------------------------------------- clock

const TITLE = "Laiks";

interface Seg {
  n: number;
  name: string;
  s: number;
  e: number;
}

/** Today's lessons that have bell times, in order. */
function segments(day: DiaryDay | undefined, bells: Record<number, [string, string]>): Seg[] {
  const seen = new Map<number, Seg>();
  for (const l of day ? orderedLessons(day) : []) {
    const n = l.lessonNumber;
    if (n != null && bells[n] && !seen.has(n)) seen.set(n, { n, name: l.classJournalName, s: toMin(bells[n][0]), e: toMin(bells[n][1]) });
  }
  return [...seen.values()];
}

const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function greeting(h: number) {
  return h >= 5 && h < 10 ? "Labrīt" : h >= 10 && h < 18 ? "Labdien" : h >= 18 && h < 23 ? "Labvakar" : "Ar labu nakti";
}

function ClockBlock({ block, editing }: BlockProps) {
  useSubjectColors();
  const now = useNow(15_000);
  const { day } = useToday();
  const bells = useBells();
  const today = day && sameDay(parseDate(day.date), now) ? day : undefined;
  const segs = segments(today, bells);
  const m = minOf(now);

  if (block.variant === "greeting")
    return (
      <Module title={TITLE}>
        <div className="py-3">
          <p className="text-sm text-muted-foreground">{greeting(now.getHours())}</p>
          <p className="mt-1 text-[length:var(--t-2xl)] leading-none font-bold tracking-tight tabular-nums">{time(now)}</p>
          <p className="mt-1.5 text-muted-foreground">{fullDate(now)}</p>
        </div>
      </Module>
    );

  if (!segs.length) return <Nothing editing={editing} title={TITLE} text="Šodien nav stundu, kam rādīt laiku." />;
  const first = segs[0];
  const last = segs[segs.length - 1];
  const cur = segs.find((x) => x.s <= m && m < x.e);
  const next = segs.find((x) => x.s > m);

  if (block.variant === "progress") {
    const span = last.e - first.s;
    const at = (x: number) => `${(Math.max(0, Math.min(span, x - first.s)) / span) * 100}%`;
    const pct = Math.round((Math.max(0, Math.min(span, m - first.s)) / span) * 100);
    return (
      <Module title={TITLE} count={`${clock(first.s)}–${clock(last.e)}`}>
        <div className="py-4">
          <div
            role="progressbar"
            aria-label="Mācību dienas gaita"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-valuetext={m < first.s ? "Diena vēl nav sākusies" : m >= last.e ? "Diena beigusies" : `${pct}% no dienas`}
            className="relative h-3 rounded-full bg-muted"
          >
            {segs.map((x) => (
              <span
                key={x.n}
                title={`${x.n}. ${x.name}`}
                className={cn("absolute inset-y-0 rounded-sm bg-(--subj)", m >= x.e && "opacity-35")}
                style={{ ...subjectStyle(x.name), left: at(x.s), width: `calc(${at(x.e)} - ${at(x.s)})` }}
              />
            ))}
            {m >= first.s && m < last.e && <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground" style={{ left: at(m) }} />}
          </div>
          <div className="relative mt-1.5 h-4 text-xs text-muted-foreground tabular-nums">
            {segs.map((x) => (
              <span key={x.n} className="absolute -translate-x-1/2" style={{ left: at((x.s + x.e) / 2) }}>
                {x.n}
              </span>
            ))}
          </div>
          <p className="mt-2 text-muted-foreground">
            {m < first.s ? `Pirmā stunda sākas ${clock(first.s)}` : m >= last.e ? "Mācību diena ir beigusies" : cur ? `${cur.n}. stunda, ${cur.name}` : `Starpbrīdis, nākamā ${next!.n}. stunda`}
          </p>
        </div>
      </Module>
    );
  }

  const lines: { big: string; text: string; name?: string }[] = [];
  if (m < first.s) lines.push({ big: duration(first.s - m), text: `līdz pirmajai stundai (${clock(first.s)})` });
  else if (m >= last.e) lines.push({ big: "Gatavs", text: `mācību diena beidzās ${clock(last.e)}` });
  else if (cur) lines.push({ big: duration(cur.e - m), text: `līdz ${cur.n}. stundas beigām (${clock(cur.e)})`, name: cur.name });
  else if (next) lines.push({ big: duration(next.s - m), text: `līdz ${next.n}. stundai (${clock(next.s)})`, name: next.name });
  return (
    <Module title={TITLE}>
      <div className="py-3">
        <p className="text-[length:var(--t-2xl)] leading-none font-bold tracking-tight tabular-nums">{lines[0].big}</p>
        <p className="mt-1.5 flex items-center gap-2 text-muted-foreground">
          {lines[0].name && <SubjectDot name={lines[0].name} />}
          <span>
            {lines[0].text}
            {lines[0].name && `, ${lines[0].name}`}
          </span>
        </p>
        {m >= first.s && m < last.e && (
          <p className="mt-3 border-t pt-3 tabular-nums">
            Diena beidzas pēc <span className="font-semibold">{duration(last.e - m)}</span> ({clock(last.e)})
          </p>
        )}
      </div>
    </Module>
  );
}

export const CLOCK_BLOCK: BlockDef = {
  type: "clock",
  name: "Laiks",
  description: "Cik ilgi līdz stundas vai dienas beigām, dienas gaita vai pulkstenis.",
  icon: Clock,
  span: 1,
  variants: [
    { id: "countdown", name: "Atpakaļskaite", description: "Cik minūšu līdz stundas un dienas beigām" },
    { id: "progress", name: "Dienas gaita", description: "Josla cauri mācību dienai ar stundām" },
    { id: "greeting", name: "Sveiciens", description: "Liels pulkstenis, datums un sveiciens" },
  ],
  Component: ClockBlock,
};

// ---------------------------------------------------------------- week

function WeekBlock({ block, editing }: BlockProps) {
  useSubjectColors();
  const { now, days, schedule, due } = useToday();
  const bells = useBells();
  const { isDone } = useHomeworkDone();
  // Saturday and Sunday look ahead to next week.
  const base = startOfWeek(now.getDay() === 0 || now.getDay() === 6 ? addDays(now, 7) : now);
  const week = Array.from({ length: 5 }, (_, i) => {
    const date = addDays(base, i);
    const day = days.find((d) => sameDay(parseDate(d.date), date));
    const lessons = day ? orderedLessons(day) : [];
    const key = isoDate(date);
    return {
      date,
      day,
      lessons,
      today: sameDay(date, now),
      tests: day ? lessons.filter((l) => isTestLesson(l, scheduledTestFor(schedule, day.date, l))).length : 0,
      homework: [...due.entries()].filter(([k]) => k.startsWith(key)).reduce((n, [, xs]) => n + xs.filter((x) => !isDone(x.task.id)).length, 0),
    };
  });
  if (!week.some((d) => d.lessons.length)) return <Nothing editing={editing} title="Nedēļa" text="Šajā nedēļā nav mācību dienu." />;
  const to = `/diary${sameDay(base, startOfWeek(now)) ? "" : `?week=${isoDate(base)}`}`;
  const wd = (d: Date, today: boolean) => (today ? <Mark>{weekdayAbbr(d)}</Mark> : weekdayAbbr(d));

  if (block.variant === "list")
    return (
      <Module title="Nedēļa" action={{ to: "/diary", label: "Dienasgrāmata" }}>
        <ul className={LIST}>
          {week.map((d) => {
            const span = d.day && dayTimes(bells, d.day);
            const meta = [span && plural(d.lessons.length, "stunda", "stundas"), d.tests > 0 && `${d.tests} pārb.`, d.homework > 0 && `${d.homework} uzd.`].filter(Boolean).join(", ");
            return (
              <li key={isoDate(d.date)}>
                <Link to={to} className={ROW}>
                  <span className="w-24 shrink-0 font-semibold">
                    {wd(d.date, d.today)} <span className="font-normal text-muted-foreground">{dayMonthShort(d.date)}</span>
                  </span>
                  {d.lessons.length ? (
                    <span className="min-w-0 flex-1 tabular-nums">
                      {span ? span.join("–") : plural(d.lessons.length, "stunda", "stundas")}
                      {meta && <span className="block text-sm text-muted-foreground">{meta}</span>}
                    </span>
                  ) : (
                    <span className="flex-1 text-muted-foreground">Nav stundu</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </Module>
    );

  return (
    <Module title="Nedēļa" action={{ to: "/diary", label: "Dienasgrāmata" }}>
      <ul className="grid grid-cols-5 gap-1.5 py-3">
        {week.map((d) => (
          <li key={isoDate(d.date)}>
            <Link to={to} className={cn("flex h-full min-h-28 flex-col items-center gap-1.5 rounded-lg px-1 py-2 text-center hover:bg-accent", d.today ? "bg-card ring-1 ring-border" : "")}>
              <span className="text-sm font-semibold">{wd(d.date, d.today)}</span>
              <span className="text-xs text-muted-foreground tabular-nums">{d.date.getDate()}.</span>
              <span className="flex flex-wrap content-start justify-center gap-1 px-0.5" role="img" aria-label={plural(d.lessons.length, "stunda", "stundas")}>
                {d.lessons.map((l, i) => (
                  <SubjectDot key={i} name={l.classJournalName} size={9} />
                ))}
              </span>
              <span className="mt-auto flex flex-col items-center gap-0.5 text-xs text-muted-foreground tabular-nums">
                {d.tests > 0 && (
                  <span className="inline-flex items-center gap-1" role="img" aria-label={plural(d.tests, "pārbaudes darbs", "pārbaudes darbi")}>
                    <PenLine aria-hidden size={12} />
                    {d.tests}
                  </span>
                )}
                {d.homework > 0 && (
                  <span className="inline-flex items-center gap-1" role="img" aria-label={plural(d.homework, "mājasdarbs", "mājasdarbi")}>
                    <BookOpen aria-hidden size={12} />
                    {d.homework}
                  </span>
                )}
                {!d.lessons.length && "brīvs"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Module>
  );
}

export const WEEK_BLOCK: BlockDef = {
  type: "week",
  name: "Nedēļa",
  description: "Pirmdiena līdz piektdiena vienā skatā: stundas, pārbaudes, uzdevumi.",
  icon: CalendarDays,
  span: 1,
  variants: [
    { id: "strip", name: "Josla", description: "Piecas kolonnas ar stundu punktiem" },
    { id: "list", name: "Saraksts", description: "Rinda katrai dienai ar laikiem" },
  ],
  Component: WeekBlock,
};
