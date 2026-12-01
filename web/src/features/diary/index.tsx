import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { addDays, dayMonth, dayMonthShort, fullDate, isoDate, parseDate, sameDay, startOfWeek, weekday } from "../../lib/format";
import { Card } from "../../ui/Card";
import { Button, Chevron } from "../../ui/Controls";
import { Page } from "../../ui/Page";
import { Empty, ErrorState, Loading } from "../../ui/States";
import { cap, hasContent, realLessons, weekdayAbbr, useTestSchedules, usePrefetchAround, useWeek } from "./data";
import { DayExtras, DayLessons } from "./DayLessons";
import { LessonSheet, type OpenLesson } from "./LessonSheet";
import { homeworkByDue, useNow, type DueTask } from "./plan";
import type { DiaryDay } from "./types";
import { useMedia } from "./useMedia";
import { WeekGrid } from "./WeekGrid";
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
  const now = useNow();
  const thisMonday = startOfWeek(now);
  const monday = parseWeek(params.get("week")) ?? thisMonday;
  const isCurrent = sameDay(monday, thisMonday);
  const desktop = useMedia("(min-width: 900px)");

  const q = useWeek(monday);
  const schedule = useTestSchedules().data;
  usePrefetchAround(monday, q.isSuccess);
  const due = useMemo(() => homeworkByDue(q.data ?? []), [q.data]);

  // Direction of the last user-initiated switch; drives the only transition on this page.
  const [dir, setDir] = useState<"prev" | "next" | null>(null);
  // Selected weekday on phones (0 = Monday). Starts on today in the current week (Monday on weekends).
  const [dayIdx, setDayIdx] = useState(() => (isCurrent ? Math.min(weekdayIndex(now), 4) : 0));
  const [open, setOpen] = useState<OpenLesson | null>(null);

  const goTo = (m: Date, d: "prev" | "next", idx?: number) => {
    setDir(d);
    const next = new URLSearchParams(params);
    if (sameDay(m, thisMonday)) next.delete("week");
    else next.set("week", isoDate(m));
    setParams(next);
    setDayIdx(idx ?? (sameDay(m, thisMonday) ? weekdayIndex(now) : 0));
  };

  const todayIdx = weekdayIndex(now);
  const onToday = isCurrent && (desktop || dayIdx === todayIdx);
  const goToday = () => {
    if (isCurrent) {
      setDir(dayIdx < todayIdx ? "next" : "prev");
      setDayIdx(todayIdx);
    } else goTo(thisMonday, monday < thisMonday ? "next" : "prev", todayIdx);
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
        {!onToday && (
          <Button className={s.todayBtn} onClick={goToday}>
            Šodien
          </Button>
        )}
      </nav>

      {q.isError ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : desktop ? (
        <div key={isoDate(monday)} className={s.week} data-dir={dir ?? undefined}>
          <DesktopWeek days={q.data} schedule={schedule} due={due} onOpen={setOpen} now={now} />
        </div>
      ) : (
        <PhoneWeek
          monday={monday}
          days={q.data}
          schedule={schedule}
          due={due}
          dayIdx={dayIdx}
          dir={dir}
          now={now}
          setDay={(i, d) => {
            setDir(d);
            setDayIdx(i);
          }}
          goWeek={(step) => goTo(addDays(monday, step * 7), step > 0 ? "next" : "prev", step > 0 ? 0 : 4)}
          onOpen={setOpen}
        />
      )}

      <LessonSheet open={open} onClose={() => setOpen(null)} />
    </Page>
  );
}

type Schedule = ReturnType<typeof useTestSchedules>["data"];

interface WeekProps {
  days?: DiaryDay[];
  schedule: Schedule;
  due: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

/** Desktop: the week as a timetable grid, then any notes. */
function DesktopWeek({ days, schedule, due, onOpen, now }: WeekProps) {
  if (!days) return <Loading lines={10} />;
  const shown = visibleDays(days);
  const withExtras = shown.filter((d) => d.diaryNotes?.length || d.behaviourEntries?.length);
  const anyLessons = shown.some((d) => realLessons(d).length);
  return (
    <div className={s.desktop}>
      {anyLessons ? (
        <WeekGrid days={shown} schedule={schedule} due={due} onOpen={onOpen} now={now} />
      ) : (
        <Card>
          <Empty title={shown.some((d) => d.isEmptyDay || d.lessons?.length) ? "Šonedēļ ir brīvdienas." : "Šai nedēļai stundas nav ierakstītas."} hint="Pārej uz citu nedēļu ar bultiņām augšā." />
        </Card>
      )}
      {withExtras.length > 0 && (
        <Card title="Piezīmes">
          {withExtras.map((d) => (
            <DayExtras key={d.date} day={d} label={cap(weekday(d.date))} />
          ))}
        </Card>
      )}
    </div>
  );
}

interface PhoneProps extends WeekProps {
  monday: Date;
  dayIdx: number;
  dir: "prev" | "next" | null;
  setDay: (i: number, dir: "prev" | "next") => void;
  goWeek: (step: 1 | -1) => void;
}

/** Phone: a day strip with date numbers, then the selected day's lessons. Swipe sideways to change the day. */
function PhoneWeek({ monday, days, schedule, due, dayIdx, dir, now, setDay, goWeek, onOpen }: PhoneProps) {
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const start = useRef<{ x: number; y: number } | null>(null);
  // Before data arrives, show the five weekdays so the strip doesn't jump.
  const strip = days
    ? visibleDays(days).map((d) => ({ date: parseDate(d.date), day: d as DiaryDay | undefined }))
    : Array.from({ length: 5 }, (_, i) => ({ date: addDays(monday, i), day: undefined as DiaryDay | undefined }));
  const idxs = strip.map((x) => weekdayIndex(x.date));
  // If the selected weekday isn't shown (e.g. an empty Sunday), fall back to the nearest shown day.
  const selPos = idxs.includes(dayIdx) ? idxs.indexOf(dayIdx) : Math.min(dayIdx, strip.length - 1);
  const selected = strip[selPos];

  const step = (by: 1 | -1) => {
    const n = selPos + by;
    if (n < 0 || n >= strip.length) goWeek(by);
    else setDay(idxs[n], by > 0 ? "next" : "prev");
  };

  const onKey = (e: KeyboardEvent) => {
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const n = (selPos + by + strip.length) % strip.length;
    setDay(idxs[n], by > 0 ? "next" : "prev");
    tabs.current[n]?.focus();
  };

  // Horizontal swipe on the day panel: pointer events only, vertical scrolling stays native (touch-action: pan-y).
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") start.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    const st = start.current;
    start.current = null;
    if (!st) return;
    const dx = e.clientX - st.x;
    const dy = e.clientY - st.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  };

  return (
    <>
      <div className={s.strip} role="tablist" aria-label="Nedēļas dienas" onKeyDown={onKey}>
        {strip.map((x, i) => {
          const isToday = sameDay(x.date, now);
          const empty = x.day ? !realLessons(x.day).length : false;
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
              onClick={() => setDay(idxs[i], i > selPos ? "next" : "prev")}
            >
              <span className={s.dayShort}>{weekdayAbbr(x.date)}</span>
              <span className={s.dayNum}>{x.date.getDate()}</span>
              {isToday && <span className="visually-hidden">, šodien</span>}
            </button>
          );
        })}
      </div>
      <section
        id="day-panel"
        role="tabpanel"
        aria-labelledby={`day-tab-${selPos}`}
        className={s.panel}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={() => (start.current = null)}
      >
        <div key={`${isoDate(monday)}-${selPos}`} className={s.week} data-dir={dir ?? undefined}>
          {selected?.day ? (
            <Card flush title={<span className={s.dayTitle}>{fullDate(selected.day.date)}</span>}>
              <div className={s.dayBody}>
                <DayLessons day={selected.day} schedule={schedule} due={due} onOpen={onOpen} now={now} />
              </div>
            </Card>
          ) : (
            <Loading lines={7} />
          )}
          {selected?.day && <DayExtras day={selected.day} />}
        </div>
      </section>
    </>
  );
}
