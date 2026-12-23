import { Check, ChevronLeft, ChevronRight, Menu, Plus, Search } from "lucide-react";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { addDays, dayMonthShort, plural, weekday, weekdayShort } from "../lib/format";
import { useMedia } from "../lib/useMedia";
import { Mark } from "../ui/Controls";
import { PHONE, schoolWeek, subj, subjectName, type SubjectKey } from "./LandingDemo";
import { BrandMark } from "./Shell";
import s from "./Landing.module.css";
import c from "./LandingCalendar.module.css";

type Look = "app" | "google" | "outlook" | "apple";
const CALENDARS = [
  { id: "google", name: "Google" },
  { id: "outlook", name: "Outlook" },
  { id: "apple", name: "Apple" },
] as const;

/** Hours the calendars show; phones stop earlier (nothing in their three days is later), so the buttons stay on screen too. */
const FROM = 8, TO = 19, TO_PHONE = 18;
const BELLS = [["08:30", "09:10"], ["09:20", "10:00"], ["10:10", "10:50"], ["11:00", "11:40"], ["11:50", "12:30"], ["12:40", "13:20"]] as const;
/** Invented lessons, Monday to Friday; "!" is a test. */
const LESSONS: (SubjectKey | `${SubjectKey}!`)[][] = [
  ["mat", "mat", "lat", "ang", "bio"],
  ["fiz", "ves!", "mat", "spo", "spo", "muz"],
  ["lat", "kim", "ang", "geo", "mat", "viz"],
  ["bio", "fiz", "mat!", "lat", "ves"],
  ["ang", "geo", "kim!", "mat", "lat"],
];
const ROOMS: Partial<Record<SubjectKey, string>> = { mat: "204", lat: "210", ang: "118", fiz: "308", kim: "312", bio: "215", ves: "301", geo: "216", muz: "105", viz: "101" };
/** What the visitor already had in that calendar. */
const OWN = [
  { day: 0, name: "Treniņš", at: ["16:00", "17:30"] },
  { day: 1, name: "Ģitāra", at: ["15:00", "16:00"] },
  { day: 2, name: "Treniņš", at: ["16:00", "17:30"] },
  { day: 3, name: "Zobārsts", at: ["14:30", "15:30"] },
  { day: 4, name: "Kino ar Annu", at: ["17:00", "18:45"] },
];

const pct = (n: number) => `${n * 100}%`;
const hours = (t: string) => Number(t.slice(0, 2)) + Number(t.slice(3)) / 60;
/** Where an event is by the clock. */
const byTime = ([a, b]: readonly string[], to: number): CSSProperties => ({ top: pct((hours(a) - FROM) / (to - FROM)), height: pct((hours(b) - hours(a)) / (to - FROM)) });
/** Where the diary puts lesson n: one under another, all the same height. */
const byLesson = (n: number): CSSProperties => ({ top: pct(n / BELLS.length), height: `calc(${pct(1 / BELLS.length)} - 6px)` });

const YEAR_MONTH = new Intl.DateTimeFormat("lv-LV", { month: "long", year: "numeric" });
const MONTH = new Intl.DateTimeFormat("lv-LV", { month: "long" });
const cols = (n: number): CSSProperties => ({ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` });

/** "Sync with your calendar": the app's diary week, which turns into the calendar the visitor picks, lessons and all. */
export function CalendarSection() {
  const [look, setLook] = useState<Look>("app");
  const frame = useRef<HTMLDivElement>(null);
  const buttons = useRef<HTMLDivElement>(null);
  const phone = useMedia(PHONE);
  const days = phone ? 3 : 5;
  const until = phone ? TO_PHONE : TO;
  const lessons = LESSONS.slice(0, days);
  const tests = lessons.flat().filter((l) => l.endsWith("!")).length;
  const picked = CALENDARS.find((x) => x.id === look);

  const sync = (to: Look) => {
    // On a phone the calendar is below the buttons: bring as much of it on screen as fits with them still there.
    if (phone && frame.current && buttons.current) {
      const below = frame.current.getBoundingClientRect().bottom + 12 - innerHeight;
      const above = buttons.current.getBoundingClientRect().top - 12;
      if (below > 0 && above > 0) scrollBy({ top: Math.min(below, above), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    setLook(to);
  };

  return (
    <section className="mx-auto grid max-w-[1280px] grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-center gap-12 px-10 pt-4 pb-32 max-[899px]:grid-cols-1 max-[899px]:gap-3 max-[899px]:px-5 max-[899px]:pt-0 max-[899px]:pb-20 min-[1180px]:gap-16">
      <div className="min-[900px]:order-2">
        <h2 className={s.h2}>Skola tavā kalendārā</h2>
        <p className="mt-5 max-w-[36rem] text-lg text-muted-foreground">
          Stundas un pārbaudes darbi nonāk kalendārā, ko jau lieto, un atjaunojas ikreiz, kad atver lietotni. Mājasdarbu vari pievienot arī pa vienam, ar savu atgādinājumu.
        </p>
        <div className="mt-6 mb-1 flex min-h-11 items-center justify-between gap-3 min-[900px]:max-w-[21rem]">
          <p className="font-semibold">Pamēģini, sinhronizē ar</p>
          {look !== "app" && (
            <button type="button" aria-label="Atpakaļ uz Noteklasi" onClick={() => sync("app")} className="-mr-2 min-h-11 rounded-md px-2 font-semibold text-primary hover:underline">
              Atpakaļ
            </button>
          )}
        </div>
        <div ref={buttons} className="flex gap-2 max-[899px]:grid max-[899px]:grid-cols-3">
          {CALENDARS.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={look === id}
              onClick={() => sync(id)}
              className={cn(c.button, "flex h-12 items-center justify-center gap-2 rounded-md bg-card px-5 text-lg font-semibold max-[899px]:gap-1.5 max-[899px]:px-1 max-[899px]:text-base ring-1 ring-input hover:bg-accent aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:ring-primary")}
            >
              {look === id && <Check aria-hidden size={18} />}
              {name}
            </button>
          ))}
        </div>
      </div>

      <div ref={frame} data-look={look} className={cn(c.frame, "shadow-(--shadow-pop) ring-1 ring-border")}>
        <div aria-hidden>
          <div key={look} className={cn(c.swap, "h-15")}>{HEADS[look](days)}</div>
          <div className={cn(c.grid, "px-3 max-[899px]:px-2", look === "google" ? "mx-2 mb-2 rounded-2xl pb-1" : "pb-3")}>
            <div key={look} className={cn(c.swap, "ml-11 grid h-14 items-center")} style={cols(days)}>
              <DayNames look={look} days={days} />
            </div>
            <div className="relative h-[31rem] max-[899px]:h-[26rem]">
              <Hours key={look} look={look} to={until} />
              <div className="absolute inset-y-0 right-0 left-11 grid" style={cols(days)}>
                {lessons.map((list, d) => (
                  <div key={d} className={cn(c.line, "relative border-l")}>
                    {OWN.filter((o) => o.day === d).map((o) => (
                      <div key={o.name} data-kind="own" className={c.event} style={byTime(o.at, until)}>{o.name}</div>
                    ))}
                    {list.map((l, n) => {
                      const test = l.endsWith("!");
                      const k = l.replace("!", "") as SubjectKey;
                      return (
                        <div key={n} data-kind={test ? "test" : "lesson"} className={c.event} style={{ ...subj(k), ...(look === "app" ? byLesson(n) : byTime(BELLS[n], until)), "--i": d * 3 + n } as CSSProperties}>
                          {look === "app" ? (
                            <>
                              <p className="truncate text-sm font-semibold max-[1179px]:text-[0.8125rem] max-[1179px]:tracking-[-0.03em]">{subjectName(k)}</p>
                              <p className="truncate text-xs text-foreground/75">{ROOMS[k] ? `kab. ${ROOMS[k]}` : "zāle"}</p>
                              {test && <p className="mt-1 text-xs"><Mark>PD</Mark></p>}
                            </>
                          ) : (
                            <span className="line-clamp-2">{subjectName(k)}{test && ": pārbaudes darbs"}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <p role="status" className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center px-4">
          {picked && (
            <span key={look} className={cn(c.toast, "flex items-center gap-2 rounded-full bg-[#1f1f1f] px-4 py-2.5 text-sm font-medium text-white shadow-lg ring-1 ring-white/20")}>
              <Check aria-hidden size={16} className="shrink-0 text-[#7ee2a0]" />
              {plural(lessons.flat().length, "stunda", "stundas")}
              {phone ? " " : `, tostarp ${plural(tests, "pārbaudes darbs", "pārbaudes darbi")}, `}
              {picked.name} kalendārā
            </span>
          )}
        </p>
      </div>
    </section>
  );
}

// ---- What each app looks like around the lessons ----

const bar = "flex h-full items-center gap-3 px-5 max-[899px]:px-3.5";
const Arrows = () => (
  <span className="flex gap-1 text-(--k-sub)">
    <ChevronLeft size={18} />
    <ChevronRight size={18} />
  </span>
);
const month = () => YEAR_MONTH.format(schoolWeek().monday);

const HEADS: Record<Look, (days: number) => ReactNode> = {
  app: (days) => {
    const { monday } = schoolWeek();
    return (
      <div className={bar}>
        <BrandMark className="size-7 shrink-0 text-base" />
        <span className="text-xl font-bold tracking-[-0.03em]">Dienasgrāmata</span>
        <span className="ml-auto text-sm font-medium whitespace-nowrap text-muted-foreground max-[899px]:text-xs max-[359px]:hidden">{dayMonthShort(monday)} – {dayMonthShort(addDays(monday, days - 1))}</span>
      </div>
    );
  },
  google: () => (
    <div className={bar}>
      <Menu size={20} className="text-(--k-sub)" />
      <span className="text-xl text-(--k-sub) max-[899px]:text-lg">Kalendārs</span>
      <span className="ml-3 rounded-full border border-(--k-sub)/50 px-4 py-1.5 text-sm font-medium max-[899px]:hidden">Šodien</span>
      <span className="max-[899px]:hidden"><Arrows /></span>
      <span className="text-lg whitespace-nowrap max-[899px]:ml-auto max-[899px]:text-sm">{month()}</span>
      <Search size={20} className="ml-auto text-(--k-sub) max-[899px]:hidden" />
    </div>
  ),
  outlook: () => (
    <div className="flex h-full flex-col text-sm">
      <div className="flex h-7 shrink-0 items-center gap-3 bg-[#0f6cbd] px-5 text-xs text-white max-[899px]:px-3.5">
        <span className="font-semibold">Outlook</span>
        <span className="mx-auto flex h-5 w-2/5 items-center gap-1.5 rounded bg-white/90 px-2 text-[#424242]"><Search size={12} />Meklēt</span>
      </div>
      <div className="flex min-h-0 flex-1 items-center gap-3 border-b border-(--k-line) px-5 max-[899px]:px-3.5">
        <span className="font-semibold text-(--k-mark)">Šodien</span>
        <Arrows />
        <span className="font-semibold">{month()}</span>
      </div>
    </div>
  ),
  apple: () => (
    <div className={bar}>
      <span className="flex gap-2">
        {["#ff5f57", "#febc2e", "#28c840"].map((x) => <span key={x} className="size-3 rounded-full" style={{ background: x }} />)}
      </span>
      <Plus size={18} className="ml-2 text-(--k-sub) max-[899px]:hidden" />
      <span className="mx-auto flex rounded-md bg-(--k-line)/70 p-0.5 text-xs font-medium max-[899px]:hidden">
        {["Diena", "Nedēļa", "Mēnesis", "Gads"].map((x) => <span key={x} className={cn("rounded-[5px] px-3 py-1", x === "Nedēļa" && "bg-(--k-bg) shadow-sm")}>{x}</span>)}
      </span>
      <span className="text-xl max-[899px]:ml-auto"><b className="capitalize">{MONTH.format(schoolWeek().monday)}</b> {schoolWeek().monday.getFullYear()}</span>
    </div>
  ),
};

function DayNames({ look, days }: { look: Look; days: number }) {
  const { monday, today } = schoolWeek();
  return Array.from({ length: days }, (_, d) => {
    const date = addDays(monday, d);
    const on = d === today;
    const n = date.getDate();
    if (look === "google")
      return (
        <p key={d} className="grid justify-items-center leading-none">
          <span className={cn("text-[0.6875rem] font-medium uppercase", on ? "text-(--k-mark)" : "text-(--k-sub)")}>{weekdayShort(date)}</span>
          <span className={cn("mt-0.5 grid size-9 place-items-center rounded-full text-[1.375rem]", on && "bg-(--k-mark) text-(--k-mark-ink)")}>{n}</span>
        </p>
      );
    if (look === "outlook")
      return (
        <p key={d} className={cn("grid h-full content-center border-t-2 pl-2 leading-tight", on ? "border-(--k-mark) text-(--k-mark)" : "border-transparent")}>
          <span className="text-lg font-semibold">{n}</span>
          <span className="truncate text-xs">{weekday(date)}</span>
        </p>
      );
    return (
      <p key={d} className={cn("flex items-center justify-center gap-1.5", look === "app" && "font-semibold")}>
        <span className="text-sm text-(--k-sub)">{weekdayShort(date)}</span>
        <span className={cn("grid size-7 place-items-center rounded-full", on && "bg-(--k-mark) font-semibold text-(--k-mark-ink)")}>{n}</span>
      </p>
    );
  });
}

/** The left column: lesson times in the diary, hours with lines across the week in a calendar. */
function Hours({ look, to }: { look: Look; to: number }) {
  if (look === "app")
    return BELLS.map(([from], n) => (
      <span key={from} className={cn(c.swap, "absolute left-0 pt-1.5 text-xs text-(--k-sub) tabular-nums")} style={{ top: pct(n / BELLS.length) }}>{from}</span>
    ));
  return Array.from({ length: to - FROM }, (_, i) => (
    <div key={i} className={cn(c.swap, c.line, "absolute right-0 left-9 border-t")} style={{ top: pct(i / (to - FROM)) }}>
      <span className={cn("absolute -left-9 text-[0.6875rem] leading-none text-(--k-sub) tabular-nums", i ? "-top-1.5" : "top-0")}>{FROM + i}:00</span>
    </div>
  ));
}
