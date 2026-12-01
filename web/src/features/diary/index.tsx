import { useRef, useState, type KeyboardEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { addDays, dayMonth, dayMonthShort, fullDate, isoDate, parseDate, sameDay, startOfWeek, weekday } from "../../lib/format";
import { Button, Chevron, Mark } from "../../ui/Controls";
import { Page } from "../../ui/Page";
import { ErrorState, Loading } from "../../ui/States";
import { cap, hasContent, weekdayAbbr, useTestSchedules, usePrefetchAround, useWeek } from "./data";
import { DayLessons } from "./DayLessons";
import { LessonSheet, type OpenLesson } from "./LessonSheet";
import type { DiaryDay } from "./types";
import { useMedia } from "./useMedia";
import s from "./Diary.module.css";

/** `?week=YYYY-MM-DD` → that week's Monday (any date in the week is accepted). */
function parseWeek(v: string | null): Date | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = parseDate(`${v}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : startOfWeek(d);
}

/** Mon–Fri always; Saturday and Sunday only when they have something in them. */
const visibleDays = (days: DiaryDay[]) => days.filter((d, i) => i < 5 || hasContent(d));

const weekdayIndex = (d: Date) => (d.getDay() + 6) % 7;

export default function Diary() {
  const [params, setParams] = useSearchParams();
  const now = new Date();
  const thisMonday = startOfWeek(now);
  const monday = parseWeek(params.get("week")) ?? thisMonday;
  const isCurrent = sameDay(monday, thisMonday);
  const desktop = useMedia("(min-width: 900px)");

  const q = useWeek(monday);
  const schedule = useTestSchedules().data;
  usePrefetchAround(monday, q.isSuccess);

  // Direction of the last user-initiated week switch; drives the only transition on this page.
  const [dir, setDir] = useState<"prev" | "next" | null>(null);
  // Selected weekday on phones (0 = Monday). Starts on today in the current week.
  const [dayIdx, setDayIdx] = useState(() => (isCurrent ? weekdayIndex(now) : 0));
  const [open, setOpen] = useState<OpenLesson | null>(null);

  const goTo = (m: Date, d: "prev" | "next") => {
    setDir(d);
    const next = new URLSearchParams(params);
    if (sameDay(m, thisMonday)) next.delete("week");
    else next.set("week", isoDate(m));
    setParams(next);
    if (sameDay(m, thisMonday)) setDayIdx(weekdayIndex(now));
  };

  const friday = addDays(monday, 4);
  const range =
    monday.getMonth() === friday.getMonth() ? `${monday.getDate()}.–${dayMonth(friday)}` : `${dayMonthShort(monday)} – ${dayMonthShort(friday)}`;

  return (
    <Page title="Dienasgrāmata">
      <nav className={s.weekNav} aria-label="Nedēļas">
        <Button variant="icon" className={s.navBtn} aria-label="Iepriekšējā nedēļa" onClick={() => goTo(addDays(monday, -7), "prev")}>
          <Chevron dir="left" />
        </Button>
        <p className={s.range} aria-live="polite">
          {range}
          {isCurrent && <span className="visually-hidden">, šī nedēļa</span>}
        </p>
        <Button variant="icon" className={s.navBtn} aria-label="Nākamā nedēļa" onClick={() => goTo(addDays(monday, 7), "next")}>
          <Chevron />
        </Button>
        {!isCurrent && (
          <Button className={s.thisWeek} onClick={() => goTo(thisMonday, monday < thisMonday ? "next" : "prev")}>
            Šī nedēļa
          </Button>
        )}
      </nav>

      <div key={isoDate(monday)} className={s.week} data-dir={dir ?? undefined}>
        {q.isError ? (
          <ErrorState error={q.error} retry={() => q.refetch()} />
        ) : desktop ? (
          <Spread days={q.data} schedule={schedule} onOpen={setOpen} />
        ) : (
          <PhoneWeek monday={monday} days={q.data} schedule={schedule} dayIdx={dayIdx} setDayIdx={setDayIdx} onOpen={setOpen} />
        )}
      </div>

      <LessonSheet open={open} onClose={() => setOpen(null)} />
    </Page>
  );
}

type Schedule = ReturnType<typeof useTestSchedules>["data"];

function DayTitle({ day, long }: { day: DiaryDay; long?: boolean }) {
  const today = sameDay(parseDate(day.date), new Date());
  const name = long ? fullDate(day.date) : cap(weekday(day.date));
  return (
    <h2 className={s.dayTitle}>
      {today && !long ? <Mark>{name}</Mark> : name}
      {!long && <span className={s.dayDate}>{dayMonthShort(day.date)}</span>}
      {today && <span className={s.todayWord}>šodien</span>}
    </h2>
  );
}

/** Desktop: an opened paper diary, Mon–Wed on the left page, the rest on the right. */
function Spread({ days, schedule, onOpen }: { days?: DiaryDay[]; schedule: Schedule; onOpen: (o: OpenLesson) => void }) {
  if (!days) {
    return (
      <div className={s.spread}>
        <div className={s.page}>
          <Loading lines={9} />
        </div>
        <div className={s.page}>
          <Loading lines={6} />
        </div>
      </div>
    );
  }
  const shown = visibleDays(days);
  const pages = [shown.slice(0, 3), shown.slice(3)];
  return (
    <div className={s.spread}>
      {pages.map((p, i) => (
        <div key={i} className={s.page}>
          {p.map((d) => (
            <section key={d.date} className={s.day} aria-label={fullDate(d.date)}>
              <DayTitle day={d} />
              <DayLessons day={d} schedule={schedule} onOpen={onOpen} dense />
            </section>
          ))}
        </div>
      ))}
    </div>
  );
}

interface PhoneProps {
  monday: Date;
  days?: DiaryDay[];
  schedule: Schedule;
  dayIdx: number;
  setDayIdx: (i: number) => void;
  onOpen: (o: OpenLesson) => void;
}

/** Phone: a day strip and the selected day's lessons. */
function PhoneWeek({ monday, days, schedule, dayIdx, setDayIdx, onOpen }: PhoneProps) {
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  // Before data arrives, show the five weekdays so the strip doesn't jump.
  const strip = days
    ? visibleDays(days).map((d) => ({ date: parseDate(d.date), day: d as DiaryDay | undefined }))
    : Array.from({ length: 5 }, (_, i) => ({ date: addDays(monday, i), day: undefined as DiaryDay | undefined }));
  const idxs = strip.map((x) => weekdayIndex(x.date));
  // If the selected weekday isn't shown (e.g. an empty Sunday), fall back to the nearest shown day.
  const selPos = idxs.includes(dayIdx) ? idxs.indexOf(dayIdx) : Math.min(dayIdx, strip.length - 1);
  const selected = strip[selPos];
  const today = new Date();

  const onKey = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const n = (selPos + step + strip.length) % strip.length;
    setDayIdx(idxs[n]);
    tabs.current[n]?.focus();
  };

  return (
    <>
      <div className={s.strip} role="tablist" aria-label="Nedēļas dienas" onKeyDown={onKey}>
        {strip.map((x, i) => {
          const isToday = sameDay(x.date, today);
          const empty = x.day ? !hasContent(x.day) : false;
          return (
            <button
              key={i}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`day-tab-${i}`}
              aria-selected={i === selPos}
              aria-controls="day-panel"
              tabIndex={i === selPos ? 0 : -1}
              className={[s.dayTab, isToday && s.today, empty && s.emptyTab].filter(Boolean).join(" ")}
              onClick={() => setDayIdx(idxs[i])}
            >
              <span className={s.dayShort}>{weekdayAbbr(x.date)}</span>
              <span className={s.dayNum}>{x.date.getDate()}</span>
              {isToday && <span className="visually-hidden">, šodien</span>}
            </button>
          );
        })}
      </div>
      <section id="day-panel" role="tabpanel" aria-labelledby={`day-tab-${selPos}`} className={s.panel}>
        {selected?.day ? (
          <>
            <DayTitle day={selected.day} long />
            <DayLessons day={selected.day} schedule={schedule} onOpen={onOpen} />
          </>
        ) : (
          <Loading lines={7} />
        )}
      </section>
    </>
  );
}
