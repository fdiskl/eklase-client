import { keyFor } from "../../lib/account";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ChevronDown } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { addDays, dayMonth, dayMonthShort, fullDate, isoDate, parseDate, sameDay, startOfWeek } from "../../lib/format";
import { Button, Chevron, Segmented } from "../../ui/Controls";
import { Modal } from "../../ui/Modal";
import { Page } from "../../ui/Page";
import { Empty, ErrorState } from "../../ui/States";
import { Skeleton } from "@/components/ui/skeleton";
import { GradeSheet } from "../grades/GradeSheet";
import { hasContent, realLessons, weekdayAbbr, useTestSchedules, usePrefetchAround, useWeek } from "./data";
import { DayExtras } from "./DayExtras";
import { DiaryMenu } from "./DiaryMenu";
import { DayLessons } from "./DayLessons";
import { parseLessonParam } from "./link";
import { LessonSheet } from "./LessonSheet";
import { homeworkByDue, openRun, useNow, type DueTask } from "./plan";
import type { DiaryDay, OpenLesson } from "./types";
import { useMedia } from "@/lib/useMedia";
import { WeekGrid, type WeekMode } from "./WeekGrid";
import { WeekPicker } from "./WeekPicker";
import { bindings, keyLabels, useShortcutOverrides, useShortcuts } from "../../app/shortcuts";
import { store } from "../../lib/local";

/** How the desktop week is laid out (see WeekGrid's `mode`). Remembered on this device; "fit" unless the old
 * expand toggle was left on. */
const weekMode = store<WeekMode>("ek.diaryMode", localStorage.getItem(keyFor("ek.diaryExpanded")) === "true" ? "full" : "fit");

const MODES: { value: WeekMode; label: string; title: string; action: string }[] = [
  { value: "fit", label: "Vienā ekrānā", title: "Visa nedēļa vienā ekrānā bez ritināšanas", action: "week.fit" },
  { value: "short", label: "Īsumā", title: "Teksts saīsināts līdz dažām rindām, lapa ritinās", action: "week.short" },
  { value: "full", label: "Pilnībā", title: "Katras stundas teksts pilnībā", action: "week.full" },
];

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

  // ?l= (see link.ts): open that lesson once its week is here, then drop it from the address.
  const wanted = params.get("l");
  useEffect(() => {
    if (!wanted || !q.data) return;
    const w = parseLessonParam(wanted);
    const day = w && q.data.find((d) => d.date.slice(0, 10) === w.date);
    const same = day ? realLessons(day).filter((l) => l.lessonNumber === w?.n) : [];
    const lesson = same.find((l) => l.classJournalName === w?.subject) ?? same[0];
    if (day) setDayIdx(weekdayIndex(parseDate(day.date)));
    if (day && lesson) setOpen(openRun([lesson], day.date, schedule, due));
    setParams((p) => (p.delete("l"), p), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, q.data]);

  const friday = addDays(monday, 4);
  const range =
    monday.getMonth() === friday.getMonth() ? `${monday.getDate()}.–${dayMonth(friday)}` : `${dayMonthShort(monday)} – ${dayMonthShort(friday)}`;

  const [notes, setNotes] = useState<DiaryDay | null>(null);

  const rangeText = (
    <span aria-live="polite" className="tabular-nums">
      {range}
      {isCurrent && <span className="visually-hidden">, šī nedēļa</span>}
    </span>
  );
  const pickWeek = (m: Date) => goTo(m, m > monday ? "next" : "prev");
  const prevWeek = () => goTo(addDays(monday, -7), "prev");
  const nextWeek = () => goTo(addDays(monday, 7), "next");
  const mode = weekMode.use();
  const keys = bindings(useShortcutOverrides());
  const setMode = (m: WeekMode) => desktop && weekMode.set(m);
  useShortcuts({
    "week.prev": prevWeek,
    "week.next": nextWeek,
    "week.today": goToday,
    "week.short": () => setMode("short"),
    "week.fit": () => setMode("fit"),
    "week.full": () => setMode("full"),
  });

  return (
    <Page
      wide
      title="Dienasgrāmata"
      actions={
        <nav className="flex items-center gap-1 max-[899px]:-mr-3 max-[899px]:gap-0" aria-label="Nedēļas">
          {desktop && (
            <span className="mr-2 self-center">
              <Segmented
                label="Nedēļas skats"
                value={mode}
                onChange={setMode}
                options={MODES.map((m) => ({
                  value: m.value,
                  label: m.label,
                  title: keys[m.action] ? `${m.title} (${keyLabels(keys[m.action]!).join("+")})` : m.title,
                }))}
              />
            </span>
          )}
          {desktop && !onToday && (
            <Button className="h-11 px-4" onClick={goToday}>
              Šodien
            </Button>
          )}
          <Button variant="icon" className="size-11" aria-label="Iepriekšējā nedēļa" onClick={prevWeek}>
            <Chevron dir="left" />
          </Button>
          {desktop && (
            <WeekPicker monday={monday} now={now} onPick={pickWeek} className="min-w-38 text-center text-[1.0625rem] font-semibold">
              {rangeText}
            </WeekPicker>
          )}
          <Button variant="icon" className="size-11" aria-label="Nākamā nedēļa" onClick={nextWeek}>
            <Chevron />
          </Button>
          {desktop && <DiaryMenu monday={monday} days={q.data} schedule={schedule} />}
        </nav>
      }
    >
      {/* Phones: "Šodien" shares the week's row, so the arrows stay put when it appears. */}
      {!desktop && (
        <div className="-mt-5 mb-2 flex min-h-11 items-center justify-between gap-2">
          <WeekPicker monday={monday} now={now} onPick={pickWeek} className="-ml-2 inline-flex items-center gap-1 text-muted-foreground">
            {rangeText}
            <ChevronDown aria-hidden size={16} />
          </WeekPicker>
          <span className="-mr-3 flex items-center gap-1">
            {!onToday && (
              <Button className="h-9 px-3 pointer-coarse:relative pointer-coarse:after:absolute pointer-coarse:after:-inset-1" onClick={goToday}>
                Šodien
              </Button>
            )}
            <DiaryMenu monday={monday} days={q.data} schedule={schedule} />
          </span>
        </div>
      )}
      {q.isError ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : desktop ? (
        <div key={isoDate(monday)} className={cn(slide(dir))}>
          <DesktopWeek days={q.data} schedule={schedule} due={due} onOpen={setOpen} onNotes={setNotes} now={now} mode={mode} />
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
      <Modal open={!!notes} onClose={() => setNotes(null)} title="Piezīmes" description={notes ? fullDate(notes.date) : undefined}>
        {notes && <DayExtras day={notes} />}
      </Modal>
      <GradeSheet />
    </Page>
  );
}

/** The only transition: when the user switches week or day, the new one slides in from that side. */
const slide = (dir: "prev" | "next" | null) => dir && cn("animate-in fade-in duration-200", dir === "next" ? "slide-in-from-right-4" : "slide-in-from-left-4");

type Schedule = ReturnType<typeof useTestSchedules>["data"];

interface WeekProps {
  days?: DiaryDay[];
  schedule: Schedule;
  due: Map<string, DueTask[]>;
  onOpen: (o: OpenLesson) => void;
  now: Date;
}

function DesktopWeek({ days, schedule, due, onOpen, onNotes, now, mode }: WeekProps & { onNotes: (d: DiaryDay) => void; mode: WeekMode }) {
  if (!days) return <DesktopWeekSkeleton />;
  const shown = visibleDays(days);
  return shown.some((d) => realLessons(d).length) ? (
    <WeekGrid days={shown} schedule={schedule} due={due} onOpen={onOpen} onNotes={onNotes} now={now} mode={mode} />
  ) : (
    <Empty title={shown.some((d) => d.isEmptyDay || d.lessons?.length) ? "Šonedēļ ir brīvdienas." : "Šai nedēļai stundas nav ierakstītas."}>
      {shown.map((d) => (
        <DayExtras key={d.date} day={d} />
      ))}
    </Empty>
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
  const { anchor, bar, stuck, top, toStart } = useStuck();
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
    toStart();
    if (n < 0 || n >= strip.length) goWeek(by);
    else setDay(idxs[n], by > 0 ? "next" : "prev");
  };

  const onKey = (e: KeyboardEvent) => {
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const n = (selPos + by + strip.length) % strip.length;
    toStart();
    setDay(idxs[n], by > 0 ? "next" : "prev");
    tabs.current[n]?.focus({ preventScroll: true });
  };

  // Horizontal swipe on the day panel: pointer events only, vertical scrolling stays native (touch-action: pan-y).
  const onDown = (e: PointerEvent) => {
    // A swipe from the screen's edge is the browser's back gesture.
    if (e.pointerType !== "mouse" && e.clientX > 24 && e.clientX < innerWidth - 24) start.current = { x: e.clientX, y: e.clientY };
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
      <div ref={anchor} />
      {/* Stays on screen while the day scrolls; its edge (and the cover over the notch) only when stuck. */}
      <div
        ref={bar}
        style={{ top }}
        className={cn(
          "sticky z-9 -mx-4 -mt-2 mb-3 bg-background px-4 py-1",
          stuck && "border-b before:absolute before:inset-x-0 before:bottom-full before:h-[env(safe-area-inset-top)] before:bg-background",
        )}
      >
        <div className="grid auto-cols-fr grid-flow-col gap-1" role="tablist" aria-label="Nedēļas dienas" onKeyDown={onKey}>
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
                className="grid min-h-16 justify-items-center gap-0.5 rounded-xl pt-1.5 pb-2 text-muted-foreground hover:bg-accent aria-selected:bg-muted aria-selected:text-foreground"
                onClick={() => {
                  toStart();
                  setDay(idxs[i], i > selPos ? "next" : "prev");
                }}
              >
                <span className={cn("text-sm font-semibold", isToday && "text-foreground")}>{weekdayAbbr(x.date)}</span>
                <span
                  className={cn(
                    "grid h-8.5 min-w-8.5 place-items-center rounded-full text-lg font-bold tabular-nums",
                    isToday ? "bg-urgent text-urgent-foreground" : empty ? "font-medium text-muted-foreground" : "text-foreground",
                  )}
                >
                  {x.date.getDate()}
                </span>
                {isToday && <span className="visually-hidden">, šodien</span>}
              </button>
            );
          })}
        </div>
      </div>
      <section
        id="day-panel"
        role="tabpanel"
        aria-labelledby={`day-tab-${selPos}`}
        className="min-h-[50dvh] touch-pan-y touch-pinch-zoom"
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={() => (start.current = null)}
      >
        <div key={`${isoDate(monday)}-${selPos}`} className={cn("grid gap-6", slide(dir))}>
          {selected?.day ? (
            <>
              {/* The strip and the week range already show the date. */}
              <h2 className="visually-hidden">{fullDate(selected.day.date)}</h2>
              <DayLessons day={selected.day} schedule={schedule} due={due} onOpen={onOpen} now={now} />
              <DayExtras day={selected.day} />
            </>
          ) : (
            <PhoneDaySkeleton />
          )}
        </div>
      </section>
    </>
  );
}

/** Reserves the lesson-number column, weekday headings, and the variable-height blocks of the week grid. */
function DesktopWeekSkeleton() {
  const heights = ["h-24", "h-28", "h-20", "h-32", "h-24", "h-20"];
  return (
    <div role="status" aria-busy="true" aria-label="Ielādē" className="grid gap-x-1.5" style={{ gridTemplateColumns: "4rem repeat(5, minmax(0, 1fr))" }}>
      <div className="grid grid-rows-[2.75rem_repeat(6,minmax(5rem,auto))]">
        <span />
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="border-t pt-2 pr-2 text-right"><Skeleton className="ml-auto h-4 w-6" /><Skeleton className="ml-auto mt-1 h-7 w-10" /></div>)}
      </div>
      {Array.from({ length: 5 }, (_, col) => (
        <div key={col} className="grid content-start gap-1 rounded-xl" aria-hidden>
          <div className="flex h-11 items-center justify-center gap-2"><Skeleton className="h-4 w-8" /><Skeleton className="size-8 rounded-full" /></div>
          {heights.map((height, row) => <div key={row} className={cn("rounded-lg border p-3", height)}><Skeleton className="h-4 w-2/3" /><Skeleton className="mt-3 h-3 w-1/2" /></div>)}
        </div>
      ))}
    </div>
  );
}

/** Mirrors the phone lesson list's number/time column and card-sized rows. */
function PhoneDaySkeleton() {
  const rows = ["h-24", "h-28", "h-20", "h-32", "h-24", "h-20", "h-24"];
  return (
    <ol role="status" aria-busy="true" aria-label="Ielādē" className="grid gap-2">
      {rows.map((height, i) => (
        <li key={i} className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-3" aria-hidden>
          <span className="pt-3"><Skeleton className="h-5 w-7" /><Skeleton className="mt-1 h-8 w-11" /></span>
          <div className={cn("rounded-xl border p-3", height)}><Skeleton className="h-4 w-2/3" /><Skeleton className="mt-3 h-3 w-1/2" /></div>
        </li>
      ))}
    </ol>
  );
}

/**
 * The phone's sticky day strip: whether it's stuck, where it sticks (under the notch, or under the Shell's archived-year
 * banner when there is one), and `toStart` to bring a newly chosen day up from its first lesson.
 */
function useStuck() {
  const anchor = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  const [top, setTop] = useState("env(safe-area-inset-top)");
  useEffect(() => {
    const check = () => {
      const el = bar.current;
      if (!el) return;
      const banner = document.getElementById("main")?.previousElementSibling as HTMLElement | null | undefined;
      setTop(banner ? `${banner.offsetHeight}px` : "env(safe-area-inset-top)");
      setStuck(window.scrollY > 0 && el.getBoundingClientRect().top <= parseFloat(getComputedStyle(el).top) + 0.5);
    };
    check();
    addEventListener("scroll", check, { passive: true });
    addEventListener("resize", check);
    return () => {
      removeEventListener("scroll", check);
      removeEventListener("resize", check);
    };
  }, []);
  const toStart = () => {
    if (!stuck || !anchor.current || !bar.current) return;
    // The anchor sits where the strip is at rest (the strip is pulled up by its -mt-2).
    window.scrollTo({ top: window.scrollY + anchor.current.getBoundingClientRect().top - 8 - parseFloat(getComputedStyle(bar.current).top) });
  };
  return { anchor, bar, stuck, top, toStart };
}
