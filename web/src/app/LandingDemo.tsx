import { Check, ChevronLeft, Paperclip } from "lucide-react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { addDays, fullDate, dayMonthShort, startOfWeek } from "../lib/format";
import { useMedia } from "../lib/useMedia";
import { Mark } from "../ui/Controls";
import { Grade } from "../ui/Grade";
import { icons } from "./icons";
import { NAV } from "./nav";
import { APP_NAME, BrandMark } from "./Shell";
import s from "./Landing.module.css";

/**
 * The app window on the landing page: four pages drawn with invented data, switched from the rail or with the same
 * number keys as in the app. On phones it is the app's phone layout: one day at a time and the tab bar. Drawn here instead of mounting the real pages, which would pull in their code and data.
 */

/** Below this the landing page, like the app, uses its phone layout. */
export const PHONE = "(max-width: 899px)";

const SUBJECTS = {
  mat: ["Matemātika", 5], lat: ["Latviešu valoda", 11], ang: ["Angļu valoda", 10], fiz: ["Fizika", 1], kim: ["Ķīmija", 8],
  bio: ["Bioloģija", 9], ves: ["Vēsture", 6], geo: ["Ģeogrāfija", 7], muz: ["Mūzika", 0], spo: ["Sports", 4], viz: ["Māksla", 2],
} as const;
export type SubjectKey = keyof typeof SUBJECTS;
export const subjectName = (k: SubjectKey) => SUBJECTS[k][0];
export const subj = (k: SubjectKey) => ({ "--subj": `var(--s-${SUBJECTS[k][1]})` }) as CSSProperties;

export function Dot({ k, className }: { k: SubjectKey; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full bg-(--subj)", className)} style={subj(k)} />;
}

/** Place in the landing order (`.land` in Landing.module.css). */
const nth = (i: number) => ({ "--i": i }) as CSSProperties;

const DEMO_PAGES = NAV.slice(0, 4);

export default function AppWindow() {
  const [page, setPage] = useState("/diary");
  // Only the first page waits for the window to slide in; pages the visitor opens start at once.
  const [opened, setOpened] = useState(false);
  const open = (to: string) => {
    setPage(to);
    setOpened(true);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest("input, textarea, select, [contenteditable=true]")) return;
      const hit = /^[1-9]$/.test(e.key) && DEMO_PAGES[Number(e.key) - 1];
      if (!hit) return;
      e.preventDefault();
      open(hit.to);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const phone = useMedia(PHONE);
  const wait = { "--wait": opened ? "0ms" : "420ms" } as CSSProperties;
  const screen = (
    <>
      {page === "/" && <Today phone={phone} />}
      {page === "/diary" && (phone ? <Day /> : <Week />)}
      {page === "/grades" && <Grades phone={phone} />}
      {page === "/mail" && (phone ? <PhoneMail /> : <Mail />)}
    </>
  );

  if (phone)
    return (
      <>
        <div role="group" aria-label="Lietotnes paraugs" style={wait} className={cn(s.window, "relative mx-auto h-[40rem] max-w-[480px] overflow-hidden rounded-[28px] bg-background px-4 py-5 shadow-(--shadow-pop) ring-1 ring-border")}>
          {screen}
          <ul className="absolute inset-x-2.5 bottom-2.5 grid h-16 grid-cols-4 gap-1 rounded-[20px] bg-card p-1 shadow-(--shadow-pop) ring-1 ring-border">
            {DEMO_PAGES.map((n) => (
              <li key={n.to}>
                <button type="button" aria-pressed={page === n.to} onClick={() => open(n.to)} className="group flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-medium text-muted-foreground aria-pressed:font-semibold aria-pressed:text-foreground">
                  <span className="grid h-7 w-12 place-items-center rounded-full transition-colors group-aria-pressed:bg-primary/12 group-aria-pressed:text-primary">{icons[n.icon]}</span>
                  {n.short ?? n.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-4 text-center text-sm text-muted-foreground">Izmēģini tepat. Dati ir izdomāti.</p>
      </>
    );

  return (
    <div role="group" aria-label="Lietotnes paraugs" style={wait} className={cn(s.window, "flex h-[38.75rem] overflow-hidden rounded-(--r-xl) bg-desk shadow-(--shadow-pop) ring-1 ring-border")}>
      <div className="flex w-[176px] shrink-0 flex-col px-2.5 py-5 min-[1180px]:w-[208px]">
        <p className="flex items-center gap-2.5 px-2.5 text-lg font-bold tracking-[-0.02em]">
          <BrandMark />
          {APP_NAME}
        </p>
        <ul className="mt-6 grid gap-0.5">
          {DEMO_PAGES.map((n, i) => (
            <li key={n.to}>
              <button
                type="button"
                aria-pressed={page === n.to}
                onClick={() => open(n.to)}
                className="flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[0.9375rem] font-medium text-muted-foreground max-[1179px]:[&_svg]:hidden hover:bg-foreground/5 hover:text-foreground aria-pressed:bg-background aria-pressed:font-semibold aria-pressed:text-foreground aria-pressed:ring-1 aria-pressed:ring-border aria-pressed:[&_svg]:text-primary"
              >
                {icons[n.icon]}
                <span className="flex-1 truncate">{n.label}</span>
                <kbd className="grid size-5 place-items-center rounded-[5px] border border-b-2 border-input bg-background font-sans text-[11px] font-semibold text-muted-foreground">{i + 1}</kbd>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-auto px-2.5 text-sm text-muted-foreground">Klikšķini vai nospied ciparu no 1 līdz {DEMO_PAGES.length}. Dati ir izdomāti.</p>
      </div>
      <div className="my-2 mr-2 min-w-0 flex-1 overflow-hidden rounded-[calc(var(--r-xl)-6px)] bg-background px-6 py-5 ring-1 ring-border min-[1180px]:px-7">
        {screen}
      </div>
    </div>
  );
}

/** This week and today's place in it; at a weekend, next week with Monday as today. */
export function schoolWeek() {
  const now = new Date();
  const weekend = now.getDay() === 0 || now.getDay() === 6;
  return { monday: addDays(startOfWeek(now), weekend ? 7 : 0), today: weekend ? 0 : now.getDay() - 1 };
}

const Title = ({ children, aside }: { children: ReactNode; aside?: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-4">
    <p className="text-[1.75rem] leading-tight font-bold tracking-[-0.03em]">{children}</p>
    {aside && <p className="text-sm font-medium text-muted-foreground">{aside}</p>}
  </div>
);

// ---- Dienasgrāmata ----

type Lesson = { k: SubjectKey; room: string; grade?: string; test?: boolean; files?: boolean };
const l = (k: SubjectKey, room: string, x: Omit<Lesson, "k" | "room"> = {}): Lesson => ({ k, room, ...x });
const WEEK: Lesson[][] = [
  [l("mat", "204", { grade: "8" }), l("mat", "204"), l("bio", "215", { files: true }), l("ves", "301"), l("ang", "118", { grade: "9" }), l("spo", "zāle"), l("lat", "210")],
  [l("lat", "210", { grade: "7" }), l("ang", "118"), l("kim", "312"), l("kim", "312", { grade: "92%", test: true }), l("geo", "216"), l("mat", "204"), l("muz", "105")],
  [l("bio", "215"), l("fiz", "308", { files: true }), l("mat", "204", { grade: "10", test: true }), l("lat", "210"), l("viz", "101"), l("viz", "101"), l("ang", "118")],
  [l("ves", "301", { files: true }), l("geo", "216", { grade: "6" }), l("fiz", "308"), l("mat", "204"), l("kim", "312"), l("lat", "210"), l("spo", "zāle", { grade: "10" })],
  [l("fiz", "308", { grade: "8" }), l("ang", "118"), l("lat", "210"), l("bio", "215", { grade: "75%" }), l("mat", "204"), l("muz", "105")],
];
const TIMES = ["08:30", "09:20", "10:20", "11:15", "12:10", "13:05", "14:00"];
const DAYS = ["Pr", "Ot", "Tr", "Ce", "Pk"];

function Week() {
  const { monday, today } = schoolWeek();
  return (
    <div className="flex h-full flex-col">
      <Title aside={`${dayMonthShort(monday)} – ${dayMonthShort(addDays(monday, 4))}`}>Dienasgrāmata</Title>
      <div className="mt-4 grid min-h-0 flex-1 grid-cols-[2.75rem_repeat(5,minmax(0,1fr))] grid-rows-[2.25rem_repeat(7,minmax(0,1fr))] gap-1.5">
        {DAYS.map((d, i) => (
          <p key={d} className="flex items-center justify-center gap-2 font-semibold" style={{ gridColumn: i + 2, gridRow: 1 }}>
            <span className="text-sm font-medium text-muted-foreground">{d}</span>
            <span className={cn("grid size-7 place-items-center rounded-full", i === today && "bg-urgent text-urgent-foreground")}>{addDays(monday, i).getDate()}</span>
          </p>
        ))}
        {TIMES.map((t, i) => (
          <p key={t} className="pt-2 text-xs text-muted-foreground tabular-nums" style={{ gridColumn: 1, gridRow: i + 2 }}>{t}</p>
        ))}
        {WEEK.flatMap((day, d) =>
          day.map((x, i) => (
            <div key={`${d}-${i}`} className={cn(s.land, "relative flex min-w-0 items-start gap-1 rounded-lg bg-[color-mix(in_srgb,var(--subj)_17%,var(--sheet))] px-2.5 py-1.5 max-[1179px]:px-2")} style={{ ...subj(x.k), ...nth(d * 3 + i), gridColumn: d + 2, gridRow: i + 2 }}>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-sm font-semibold max-[1179px]:text-[0.8125rem] max-[1179px]:tracking-[-0.02em]">{subjectName(x.k)}</p>
                <p className="mt-0.5 truncate text-xs text-foreground/75">{x.room === "zāle" ? x.room : `kab. ${x.room}`}</p>
              </div>
              {x.files && <Paperclip aria-label="ar pielikumu" size={14} className="mt-1 text-foreground/70 max-[1179px]:absolute max-[1179px]:right-2 max-[1179px]:bottom-2" />}
              {/* On a narrow window the grade moves under the name, which needs the whole width. */}
              {x.grade && <span className="flex max-[1179px]:absolute max-[1179px]:right-1 max-[1179px]:bottom-1"><Grade value={x.grade} test={x.test} size="sm" /></span>}
            </div>
          )),
        )}
      </div>
    </div>
  );
}

/** The phone diary: pick a day, see its lessons. */
function Day() {
  const { monday, today } = schoolWeek();
  const [day, setDay] = useState(today);
  return (
    <div>
      <Title>Dienasgrāmata</Title>
      <div className="mt-3 grid grid-cols-5 gap-1">
        {DAYS.map((d, i) => (
          <button key={d} type="button" aria-pressed={i === day} onClick={() => setDay(i)} className="grid justify-items-center gap-0.5 rounded-xl py-1.5 text-sm font-medium text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground">
            {d}
            <span className={cn("grid size-7 place-items-center rounded-full text-base font-semibold text-foreground", i === today && "bg-urgent text-urgent-foreground")}>{addDays(monday, i).getDate()}</span>
          </button>
        ))}
      </div>
      <ul key={day} className="mt-3 grid gap-1.5">
        {WEEK[day].map((x, i) => (
          <li key={i} className={cn(s.land, "grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-2")} style={nth(i * 2)}>
            <span className="text-sm text-muted-foreground tabular-nums">{TIMES[i]}</span>
            <span className="flex h-[3.125rem] items-center gap-2 rounded-xl bg-[color-mix(in_srgb,var(--subj)_17%,var(--sheet))] px-3" style={subj(x.k)}>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate font-semibold">{subjectName(x.k)}</span>
                <span className="block text-xs text-foreground/75">{x.room === "zāle" ? "sporta zāle" : `kab. ${x.room}`}</span>
              </span>
              {x.files && <Paperclip aria-label="ar pielikumu" size={16} className="text-foreground/70" />}
              {x.grade && <Grade value={x.grade} test={x.test} size="sm" />}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- Šodien ----

const HOMEWORK: { k: SubjectKey; text: string; due: string; soon?: boolean }[] = [
  { k: "mat", text: "Mācību grāmata, 56. lpp., 3.–7. uzdevums", due: "rīt", soon: true },
  { k: "fiz", text: "Pabeigt laboratorijas darba aprakstu", due: "rīt", soon: true },
  { k: "ang", text: "Eseja par savu pilsētu, 180 vārdi", due: "parīt" },
  { k: "ves", text: "Izlasīt 12. tematu un atbildēt uz jautājumiem", due: "piektdien" },
  { k: "bio", text: "Sagatavot īsu ziņojumu par šūnas uzbūvi", due: "pirmdien" },
];

const Head = ({ children, note }: { children: ReactNode; note?: ReactNode }) => (
  <p className="flex items-center gap-2 border-b-2 border-foreground/80 pb-2 font-semibold dark:border-foreground/40">
    {children}
    {note && <span className="text-sm">{note}</span>}
  </p>
);

function Today({ phone }: { phone: boolean }) {
  const { monday, today } = schoolWeek();
  const [done, setDone] = useState<number[]>([]);
  const left = HOMEWORK.filter((h, i) => h.soon && !done.includes(i)).length;
  return (
    <div>
      <Title>{fullDate(addDays(monday, today))}</Title>
      <div className="mt-5 grid grid-cols-[minmax(0,6fr)_minmax(0,5fr)] gap-8 max-[899px]:grid-cols-1 max-[899px]:gap-5">
        <div>
          <Head note={left > 0 && <Mark>{left} līdz rītam</Mark>}>Mājasdarbi</Head>
          <ul>
            {HOMEWORK.slice(0, phone ? 3 : undefined).map((h, i) => {
              const on = done.includes(i);
              return (
                <li key={h.k} className={cn(s.land, "border-b")} style={nth(i * 2)}>
                  <button type="button" role="checkbox" aria-checked={on} onClick={() => setDone(on ? done.filter((x) => x !== i) : [...done, i])} className="flex w-full items-start gap-3 py-3 text-left">
                    <span aria-hidden className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-[6px] border-2 border-input", on && "border-primary bg-primary text-primary-foreground")}>
                      {on && <Check size={14} strokeWidth={3} />}
                    </span>
                    <span className={cn("min-w-0 flex-1", on && "text-muted-foreground line-through")}>
                      <span className="flex items-center gap-2 font-semibold"><Dot k={h.k} />{subjectName(h.k)}</span>
                      <span className="block truncate text-sm text-muted-foreground">{h.text}</span>
                    </span>
                    <span className="text-sm text-muted-foreground">{h.soon && !on ? <Mark>{h.due}</Mark> : h.due}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="grid content-start gap-7">
          <div>
            <Head>Pēdējās atzīmes</Head>
            <ul>
              {([["mat", "10", "Kvadrātvienādojumi", true], ["kim", "92%", "Šķīdumi", true], ["geo", "6", "Klimata joslas", false]] as const).map(([k, g, t, test], i) => (
                <li key={k} className={cn(s.land, "flex items-center gap-3 border-b py-2.5")} style={nth(i * 2 + 3)}>
                  <Grade value={g} test={test} />
                  <span className="min-w-0"><span className="block font-semibold">{subjectName(k)}</span><span className="block truncate text-sm text-muted-foreground">{t}</span></span>
                </li>
              ))}
            </ul>
          </div>
          <div className="max-[899px]:hidden">
            <Head>Pārbaudes darbi</Head>
            <p className="flex items-center gap-2 py-3 font-semibold"><Dot k="ves" /><span className="flex-1">Vēsture</span><Mark>rīt</Mark></p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- Atzīmes ----

const ROWS: { k: SubjectKey; grades: string[]; avg: string }[] = [
  { k: "ang", grades: ["9", "8", "10", "9"], avg: "9,00" },
  { k: "bio", grades: ["7", "8", "8", "9"], avg: "8,00" },
  { k: "fiz", grades: ["6", "7", "8", "8"], avg: "7,25" },
  { k: "geo", grades: ["8", "9", "6"], avg: "7,67" },
  { k: "lat", grades: ["7", "8", "7", "7"], avg: "7,25" },
  { k: "mat", grades: ["7", "9", "8", "10"], avg: "8,50" },
];

function Grades({ phone }: { phone: boolean }) {
  return (
    <div>
      <Title aside="1. semestris">Atzīmes</Title>
      <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-end gap-8 max-[899px]:gap-5">
        <div>
          <p className="text-sm text-muted-foreground">Vidējā atzīme</p>
          <p className="text-[3.5rem] leading-none font-bold tracking-[-0.04em] tabular-nums">7,94</p>
          <p className="mt-2 text-sm text-muted-foreground">klasē 7,41</p>
        </div>
        <svg viewBox="0 0 520 110" className={cn(s.draw, "h-[110px] w-full")} preserveAspectRatio="none" role="img" aria-label="Vidējā atzīme semestra laikā pakāpeniski aug un ir virs klases vidējās">
          {[12, 48, 84].map((y) => <line key={y} x1="0" x2="520" y1={y} y2={y} stroke="var(--rule)" vectorEffect="non-scaling-stroke" />)}
          <line x1="0" x2="520" y1="66" y2="66" stroke="var(--pencil)" strokeDasharray="4 4" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          <polyline points="0,88 45,72 95,94 150,80 205,82 250,60 310,64 365,46 420,50 470,34 520,30" fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <ul className="mt-5 border-t">
        {ROWS.map((r, i) => (
          <li key={r.k} className={cn(s.land, "grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] items-center gap-4 border-b py-2 max-[899px]:grid-cols-[minmax(0,1fr)_auto_2.75rem] max-[899px]:gap-3")} style={nth(i * 2)}>
            <span className="flex min-w-0 items-center gap-2.5 font-semibold"><Dot k={r.k} /><span className="truncate">{subjectName(r.k)}</span></span>
            <span className="flex gap-1.5">{r.grades.slice(phone ? -3 : 0).map((g, i, shown) => <Grade key={i} value={g} size={phone ? "sm" : "md"} test={i === shown.length - 1} />)}</span>
            <span className="text-lg font-semibold tabular-nums">{r.avg}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- Pasts ----

const LETTERS = [
  { from: "Klases audzinātāja", subject: "Ekskursija uz Cēsīm", when: "08:12", body: ["Labdien!", "Nākamnedēļ dodamies ekskursijā uz Cēsīm. Autobuss atiet no skolas plkst. 8.30, atpakaļ būsim ap 16.00.", "Lūdzu, paņemiet līdzi siltu apģērbu un pusdienas. Programma ir pielikumā."], file: "Programma.pdf" },
  { from: "Fizikas skolotājs", subject: "Laboratorijas darbs", when: "vakar", body: ["Sveiki!", "Darba aprakstu var iesniegt līdz rītdienai. Grafiku drīkst zīmēt ar roku vai datorā."], file: "Paraugs.docx" },
  { from: "Skolas bibliotēka", subject: "Grāmatu nodošana", when: "vakar", body: ["Labdien!", "Atgādinām nodot semestrī izmantotās grāmatas. Bibliotēka ir atvērta katru dienu līdz 16.00."] },
  { from: "Direktores vietniece", subject: "Izmaiņas stundu sarakstā", when: "pirmdien", body: ["Labdien!", "Piektdien 7. stunda nenotiks. Pārējās stundas ir pēc saraksta."] },
];

type Letter = (typeof LETTERS)[number];

const LetterRow = ({ x }: { x: Letter }) => (
  <>
    <span className="flex justify-between gap-2 text-sm text-muted-foreground"><span className="truncate">{x.from}</span><span className="shrink-0">{x.when}</span></span>
    <span className="block truncate font-semibold">{x.subject}</span>
  </>
);

const LetterBody = ({ m }: { m: Letter }) => (
  <div className={s.land}>
    <p className="text-[length:var(--t-lg)] leading-tight font-bold tracking-[-0.02em]">{m.subject}</p>
    <p className="mt-1 text-sm text-muted-foreground">{m.from}, {m.when}</p>
    <div className="mt-5 grid gap-3">{m.body.map((p) => <p key={p}>{p}</p>)}</div>
    {m.file && <p className="mt-6 inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold"><Paperclip aria-hidden size={16} className="text-primary" />{m.file}</p>}
  </div>
);

function Mail() {
  const [open, setOpen] = useState(0);
  return (
    <div>
      <Title>Pasts</Title>
      <div className="mt-5 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-7">
        <ul className="border-t">
          {LETTERS.map((x, i) => (
            <li key={x.subject} className={cn(s.land, "border-b py-1")} style={nth(i * 2)}>
              <button type="button" aria-pressed={i === open} onClick={() => setOpen(i)} className="block w-full rounded-lg px-3 py-2.5 text-left hover:bg-accent aria-pressed:bg-muted">
                <LetterRow x={x} />
              </button>
            </li>
          ))}
        </ul>
        <LetterBody key={open} m={LETTERS[open]} />
      </div>
    </div>
  );
}

/** On phones a letter takes the list's place. */
function PhoneMail() {
  const [open, setOpen] = useState<Letter | null>(null);
  if (open)
    return (
      <div>
        <button type="button" onClick={() => setOpen(null)} className="mb-3 -ml-1 flex h-11 items-center gap-1 font-semibold text-primary">
          <ChevronLeft aria-hidden size={20} />
          Pasts
        </button>
        <LetterBody m={open} />
      </div>
    );
  return (
    <div>
      <Title>Pasts</Title>
      <ul className="mt-4 border-t">
        {LETTERS.map((x, i) => (
          <li key={x.subject} className={cn(s.land, "border-b")} style={nth(i * 2)}>
            <button type="button" onClick={() => setOpen(x)} className="block w-full py-3 text-left"><LetterRow x={x} /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}
