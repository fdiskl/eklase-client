import { Check, Minus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/utils";
import { isReached, lowestNeeded, mean, plainItems, round2 } from "../features/grades/stats";
import { fmtNum } from "../lib/format";
import { setAppearance, tokens, useAppearance, type Theme } from "../lib/theme";
import { THEMES } from "../lib/themes";
import { useMedia } from "../lib/useMedia";
import { Mark, Segmented } from "../ui/Controls";
import { Grade, gradeBand } from "../ui/Grade";
import AppWindow, { Dot, PHONE, subjectName, type SubjectKey } from "./LandingDemo";
import { LOGIN_FIELD } from "./Login";
import { APP_NAME } from "./Shell";
import s from "./Landing.module.css";

/**
 * The signed-out page in browsers, phones included (Login shows it; Telegram gets the form alone), drawn as an
 * exercise book: the cover carries the sign-in form as its label, the pages inside have parts to try, and the back
 * cover asks to sign in again. The theme picker really changes the theme (and keeps it).
 */
export default function Landing({ form }: { form: ReactNode }) {
  return (
    <div className="min-h-dvh overflow-x-clip bg-background">
      <div className={cn(s.cover, "pt-[env(safe-area-inset-top)]")}>
        <div className={WRAP}>
          <header className="flex h-20 items-center gap-3 max-[899px]:h-16">
            <span aria-hidden className="grid size-9 place-items-center rounded-[10px] bg-(--cover-ink) text-xl leading-none font-extrabold text-(--cover)">n</span>
            <span className="text-lg font-bold tracking-[-0.02em]">{APP_NAME}</span>
            <a href={TELEGRAM} target="_blank" rel="noreferrer" className="ml-auto flex h-11 items-center font-semibold underline-offset-4 hover:underline">
              Atvērt Telegramā
            </a>
          </header>
          <section className="grid grid-cols-[minmax(0,1fr)_340px] items-center gap-10 pt-6 pb-16 max-[899px]:grid-cols-[minmax(0,1fr)_320px] max-[899px]:gap-7 max-[699px]:grid-cols-1 max-[899px]:pt-4 max-[899px]:pb-12 min-[1180px]:grid-cols-[minmax(0,1fr)_392px] min-[1180px]:gap-16">
            <div>
              <h1 className={s.hero}>
                <span>E-klase,</span> <span>tikai ātrāka</span> <span>un skaistāka</span>
              </h1>
              <p className="mt-8 max-w-[34rem] text-lg text-pretty max-[899px]:mt-5 max-[899px]:text-base min-[1180px]:text-xl">
                Neoficiāls E-klases klients skolēniem un vecākiem. Stundas, mājasdarbi, atzīmes un pasts vienuviet, un tas atveras uzreiz.
              </p>
            </div>
            <div className={cn(s.sticker, "max-w-[440px] text-foreground")}>{form}</div>
          </section>
        </div>
      </div>

      <div className={cn(s.cover, s.straddle)}>
        <div className={cn(WRAP, "text-foreground")}>
          <AppWindow />
        </div>
      </div>

      <Calculator />
      <Themes />
      <Board />
      <More />

      <footer className={s.cover}>
        <div className={cn(WRAP, "py-24 max-[899px]:pt-16 max-[899px]:pb-[calc(2.5rem+env(safe-area-inset-bottom))]")}>
          <h2 className={cn(s.h2, "max-w-[14ch]")}>Tava E-klase jau ir gatava</h2>
          <p className="mt-5 max-w-[34rem] text-lg">Jauns konts nav vajadzīgs. Pieslēdzies ar to pašu lietotājvārdu un paroli kā <span className="whitespace-nowrap">e-klase.lv</span>.</p>
          <button type="button" onClick={toForm} className="mt-8 h-12 rounded-md bg-(--cover-ink) px-7 text-lg font-semibold text-(--cover) hover:opacity-90">
            Pieslēgties
          </button>
          <p className="mt-20 max-w-[44rem] max-[899px]:mt-14 text-sm">
            Neoficiāls E-klases klients. Parole tiek nosūtīta tikai uz auth.e-klase.lv, un lietotne E-klasē neko nemaina, izņemot vēstules, ko tu pats nosūti.
          </p>
        </div>
      </footer>
    </div>
  );
}

const WRAP = "mx-auto max-w-[1280px] px-10 max-[899px]:px-5";
const TELEGRAM = "https://t.me/eklaseuibot";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function toForm() {
  const el = document.getElementById(LOGIN_FIELD);
  el?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "center" });
  el?.focus({ preventScroll: true });
}

/** Marks the element with `data-seen` once enough of it is on screen, which starts its entrance (Landing.module.css). */
function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      el.dataset.seen = "";
      io.disconnect();
    }, { rootMargin: "0px 0px -18% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}
const nth = (i: number) => ({ "--i": i }) as CSSProperties;

function Intro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2 className={s.h2}>{title}</h2>
      <p className="mt-5 max-w-[36rem] text-lg text-muted-foreground">{children}</p>
    </>
  );
}

// ---- Calculator: which grade is needed, with the app's own maths ----

const MOST_WORKS = 6;

/** The fewest works that reach the target, and the lowest grade that does it in each of them. */
function needed(grades: number[], target: number) {
  const items = plainItems(grades);
  for (let count = 1; count <= MOST_WORKS; count++) {
    const grade = lowestNeeded(items, target, count, "numeric");
    if (grade !== null) return { count, grade };
  }
  return null;
}

function Calculator() {
  const [grades, setGrades] = useState([7, 8, 7, 9]);
  const [target, setTarget] = useState(8);
  const avg = mean(grades);
  const reached = isReached(plainItems(grades), target);
  const need = needed(grades, target);
  const answer = !need
    ? `Ar ${MOST_WORKS} darbiem vēl nepietiek, pat ja visos ir 10.`
    : need.count === 1
      ? need.grade === 1
        ? "Derēs jebkura atzīme."
        : reached
          ? `Vidējā jau ir sasniegta. Lai to noturētu, nākamajā darbā vajag vismaz ${need.grade}.`
          : `Nākamajā darbā vajag ${need.grade === 10 ? "10" : `vismaz ${need.grade}`}.`
      : `Ar vienu darbu nepietiek. Vajag ${need.count} darbus, katrā ${need.grade === 10 ? "10" : `vismaz ${need.grade}`}.`;

  return (
    <section className={cn(WRAP, "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-12 py-32 max-[899px]:py-20 max-[699px]:grid-cols-1 max-[699px]:gap-8 min-[1180px]:gap-24")}>
      <div>
        <Intro title="Kāda atzīme vajadzīga?">
          Saliec savas atzīmes, izvēlies vidējo un uzreiz redzi atbildi. Pēc pieslēgšanās kalkulators jau zina tavas atzīmes un to svarus.
        </Intro>

        <p id="calc-grades" className="mt-10 font-semibold">Tavas atzīmes</p>
        <ul aria-labelledby="calc-grades" className="mt-3 flex min-h-14 flex-wrap gap-2 pointer-coarse:gap-3">
          {grades.map((g, i) => (
            <li key={i} className={s.added}>
              <button type="button" aria-label={`Noņemt atzīmi ${g}`} onClick={() => setGrades(grades.filter((_, j) => j !== i))} className="group relative block rounded-xl">
                <Grade value={String(g)} size="lg" />
                <span aria-hidden className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-foreground text-background opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:opacity-100">
                  <X size={12} strokeWidth={3} />
                </span>
              </button>
            </li>
          ))}
          {!grades.length && <li className="self-center text-muted-foreground">Pievieno kādu atzīmi.</li>}
        </ul>
        <div role="group" aria-label="Pievienot atzīmi" className="mt-4 flex flex-wrap items-center gap-1 max-[899px]:grid max-[899px]:max-w-[400px] max-[899px]:grid-cols-5 max-[899px]:gap-2">
          <Plus aria-hidden size={18} className="mr-1 text-muted-foreground max-[899px]:hidden" />
          {Array.from({ length: 10 }, (_, i) => i + 1).map((g) => (
            <button key={g} type="button" aria-label={`Pievienot ${g}`} disabled={grades.length >= 12} onClick={() => setGrades([...grades, g])} className="h-9 min-w-8 rounded-md border min-[1180px]:min-w-9 font-semibold tabular-nums hover:bg-accent disabled:opacity-40 max-[899px]:h-11">
              {g}
            </button>
          ))}
        </div>

        <div className="mt-10 flex items-end gap-12 whitespace-nowrap max-[899px]:mt-8 max-[899px]:gap-6">
          <div>
            <p className="font-semibold">Vidējā tagad</p>
            <p className="mt-1 text-[2.5rem] leading-[1.1] font-bold tracking-[-0.03em] tabular-nums">{avg === null ? "–" : fmtNum(round2(avg), 2)}</p>
          </div>
          <div>
            <p className="font-semibold">Vidējā, ko gribi</p>
            <div className="mt-1 flex items-center gap-3">
              <Step label="Mazāk" off={target <= 4} onClick={() => setTarget(target - 0.5)}><Minus size={18} /></Step>
              <span aria-live="polite" className="min-w-[4rem] text-center text-[2.5rem] leading-[1.1] font-bold tracking-[-0.03em] tabular-nums">{fmtNum(target, 1)}</span>
              <Step label="Vairāk" off={target >= 10} onClick={() => setTarget(target + 0.5)}><Plus size={18} /></Step>
            </div>
          </div>
        </div>
      </div>

      <div>
        <div aria-hidden className="flex h-[380px] max-w-[400px] flex-wrap content-center gap-4 max-[899px]:h-[232px] max-[899px]:content-start max-[899px]:gap-3">
          {Array.from({ length: need?.count ?? 1 }, (_, i) => (
            <span
              // A changed answer is a new tile, so it is stamped again.
              key={`${need?.count}-${need?.grade}-${i}`}
              className={cn(s.answer, !need || need.count === 1 ? "h-[340px] text-[14rem] max-[899px]:h-[232px] max-[899px]:text-[9.5rem]" : need.count > 4 ? "h-[120px] text-[4.5rem] max-[899px]:h-[96px] max-[899px]:text-[3.5rem]" : "h-[180px] text-[7rem] max-[899px]:h-[108px] max-[899px]:text-[4.25rem]")}
              style={{ "--i": i, "--chip": `var(--g-${need ? gradeBand(String(need.grade)) : "none"})`, "--chip-ink": `var(--g-${need ? gradeBand(String(need.grade)) : "none"}-ink)` } as CSSProperties}
            >
              {need ? need.grade : "?"}
            </span>
          ))}
        </div>
        <p aria-live="polite" className="mt-5 min-h-[4.5rem] max-w-[26rem] max-[899px]:min-h-[3.5rem] text-xl font-semibold tracking-[-0.01em]">{answer}</p>
      </div>
    </section>
  );
}

function Step({ label, off, onClick, children }: { label: string; off: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} disabled={off} onClick={onClick} className="grid size-10 place-items-center rounded-full pointer-coarse:size-11 border hover:bg-accent disabled:opacity-40">
      {children}
    </button>
  );
}

// ---- Themes: the page itself changes ----

/** A theme's tokens as CSS variables, so its book on the shelf wears that theme. */
const SHELF = THEMES.map((t) => ({ t, vars: Object.fromEntries(Object.entries(tokens(t)).map(([k, v]) => [`--${k}`, v])) as CSSProperties }));

type TransitionDocument = { startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } };

/** Change the theme with the new colours spreading from the clicked spot (at once with reduced motion or in browsers without view transitions). */
function repaint(theme: string, e: MouseEvent<HTMLElement>) {
  const doc = document as unknown as TransitionDocument;
  const change = () => flushSync(() => setAppearance({ theme }));
  if (!doc.startViewTransition || calm()) return change();
  const box = e.currentTarget.getBoundingClientRect();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const root = document.documentElement;
  root.dataset.repaint = "";
  const vt = doc.startViewTransition(change);
  // Rejects when another click skips this transition: nothing to animate then.
  vt.ready.then(
    () => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 520, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }),
    () => {},
  );
  void vt.finished.finally(() => delete root.dataset.repaint);
}

function Themes() {
  const current = useAppearance().theme;
  const shelf = useSeen<HTMLUListElement>();
  const phone = useMedia(PHONE);
  return (
    <div className="bg-desk">
      <section className={cn(WRAP, "py-28 max-[899px]:py-16")}>
        <div className="flex items-end justify-between gap-12 max-[899px]:flex-col max-[899px]:items-start max-[899px]:gap-6">
          <div>
            <Intro title="Izvēlies sev burtnīcu">
              Izvēlies jebkuru no {THEMES.length} tēmām, un visa lapa pārkrāsosies. Izvēle paliks arī pēc pieslēgšanās, un iestatījumos vari izveidot pats savu.
            </Intro>
          </div>
          <button type="button" aria-pressed={current === "auto"} onClick={(e) => repaint("auto", e)} className="flex h-11 shrink-0 items-center gap-2 rounded-md bg-background px-4 font-semibold ring-1 ring-input hover:bg-accent">
            {current === "auto" && <Check aria-hidden size={18} className="text-primary" />}
            Kā sistēmā
          </button>
        </div>
        <ul ref={shelf} className={cn(s.shelf, "min-[900px]:mt-14 min-[900px]:grid min-[900px]:grid-cols-8 min-[900px]:gap-x-4 min-[900px]:gap-y-7 min-[1180px]:gap-x-6")}>
          {SHELF.map(({ t, vars }, i) => (
            <li key={t.id} style={nth(phone ? Math.min(i, 12) : (i % 8) + Math.floor(i / 8) * 3)}>
              <button type="button" aria-pressed={current === t.id} onClick={(e) => repaint(t.id, e)} className="block w-full rounded-md text-left">
                <span className={cn(s.book, t.dark ? s.bookDark : s.bookLight)} style={vars}>
                  <span aria-hidden className={s.label}>
                    <span className="block h-[5px] w-4/5 rounded-full bg-foreground" />
                    <span className="mt-[9%] block h-[5px] w-3/5 rounded-[1px] bg-urgent" />
                    <span className="mt-[14%] flex gap-[6%]">
                      {["top", "good", "mid", "low"].map((g) => <span key={g} className="aspect-square flex-1 rounded-[30%]" style={{ background: `var(--g-${g})` }} />)}
                    </span>
                  </span>
                </span>
                <span className={cn("mt-2 flex items-start gap-1 text-sm leading-tight", current === t.id ? "font-semibold" : "text-muted-foreground")}>
                  {t.name}
                  {current === t.id && <Check aria-hidden size={16} className="shrink-0 text-primary" />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

// ---- Today board: the four presets, drawn as blocks ----

const BLOCK_NAMES = { now: "Tagad un pēc tam", homework: "Mājasdarbi", grades: "Pēdējās atzīmes", tests: "Pārbaudes darbi", notices: "Ņem vērā", day: "Dienas stundas" };
type Mini = { type: keyof typeof BLOCK_NAMES; span: number };
// Mirrors PRESETS in features/today/layout/store.ts (copied, so the login screen doesn't load the Today page's code).
// Phones show every layout in one column, as the app does; `phone` is the description where that changes it.
const PRESETS: { id: string; name: string; description: string; phone?: string; columns: number; gap: number; blocks: Mini[] }[] = [
  { id: "classic", name: "Klasisks", description: "Uzdevumi un atzīmes blakus, visa diena apakšā.", phone: "Uzdevumi un atzīmes augšā, visa diena apakšā.", columns: 3, gap: 12,
    blocks: [{ type: "homework", span: 1 }, { type: "grades", span: 1 }, { type: "tests", span: 1 }, { type: "notices", span: 1 }, { type: "day", span: 2 }] },
  { id: "focus", name: "Fokuss", description: "Tikai šī brīža stunda un dienas plāns.", columns: 1, gap: 18,
    blocks: [{ type: "now", span: 0 }, { type: "day", span: 0 }] },
  { id: "compact", name: "Kompakts", description: "Viss vienā ekrānā: īsi saraksti trīs kolonnās.", phone: "Viss īsi, un šī brīža stunda pašā augšā.", columns: 3, gap: 8,
    blocks: [{ type: "now", span: 0 }, { type: "homework", span: 1 }, { type: "tests", span: 1 }, { type: "grades", span: 1 }, { type: "day", span: 2 }, { type: "notices", span: 1 }] },
  { id: "student", name: "Mācības", description: "Uzdevumi un pārbaudes darbi pirmajā vietā.", columns: 2, gap: 12,
    blocks: [{ type: "now", span: 0 }, { type: "homework", span: 1 }, { type: "tests", span: 1 }, { type: "day", span: 0 }, { type: "grades", span: 1 }, { type: "notices", span: 1 }] },
];

function Board() {
  const [id, setId] = useState(PRESETS[0].id);
  const preset = PRESETS.find((p) => p.id === id)!;
  const phone = useMedia(PHONE);
  const columns = phone ? 1 : preset.columns;
  // Blocks glide to their new places (view transitions), unless reduced motion is on or the browser lacks them.
  const choose = (next: string) => {
    const doc = document as unknown as TransitionDocument;
    if (!doc.startViewTransition || calm()) return setId(next);
    doc.startViewTransition(() => flushSync(() => setId(next)));
  };
  return (
    <section className={cn(WRAP, "grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-12 py-32 max-[899px]:grid-cols-1 max-[899px]:gap-8 max-[899px]:py-20 min-[1180px]:gap-20")}>
      <div>
        <Intro title="Sākumlapa, kā tev ērtāk">
          Stundas, mājasdarbi, atzīmes, pasts, piezīmes un darāmo darbu saraksti ir bloki. Velc tos citā secībā, maini platumu un izskatu vai sāc no gatava izkārtojuma.
        </Intro>
        <div className="mt-8">
          <Segmented label="Izkārtojums" value={id} onChange={choose} options={PRESETS.map((p) => ({ value: p.id, label: p.name }))} />
          <p className="mt-3 text-muted-foreground" aria-live="polite">{(phone && preset.phone) || preset.description}</p>
        </div>
      </div>
      {/* On wide screens a fixed height that every preset fills, so the page doesn't jump when switching. */}
      <div className="grid rounded-(--r-xl) bg-desk p-4 max-[899px]:p-3 min-[900px]:h-[480px]" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: phone ? 8 : preset.gap }}>
        {preset.blocks.map((b) => (
          <div
            key={b.type}
            data-mini
            className="rounded-xl bg-card px-4 py-3 ring-1 ring-border"
            style={{ gridColumn: `span ${b.span === 0 ? columns : Math.min(b.span, columns)}`, viewTransitionName: `mini-${b.type}` } as CSSProperties}
          >
            <p className="mb-2 truncate text-sm font-semibold">{BLOCK_NAMES[b.type]}</p>
            <MiniBody type={b.type} />
          </div>
        ))}
      </div>
    </section>
  );
}

const Line = ({ k, end }: { k: SubjectKey; end?: ReactNode }) => (
  <span className="flex items-center gap-2 text-sm">
    <Dot k={k} />
    <span className="min-w-0 flex-1 truncate">{subjectName(k)}</span>
    {end}
  </span>
);

function MiniBody({ type }: { type: Mini["type"] }) {
  switch (type) {
    case "now":
      return (
        <div className="grid grid-cols-2 gap-4">
          <Line k="fiz" end={<span className="text-muted-foreground">līdz 10:00</span>} />
          <Line k="mat" end={<span className="text-muted-foreground">10:20</span>} />
        </div>
      );
    case "day":
      return (
        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 max-[479px]:grid-cols-1">
          {(["bio", "fiz", "mat", "lat", "viz", "ang"] as const).map((k, i) => (
            <Line key={k} k={k} end={<span className="text-xs text-muted-foreground tabular-nums">{["08:30", "09:20", "10:20", "11:15", "12:10", "14:00"][i]}</span>} />
          ))}
        </div>
      );
    case "grades":
      return (
        <div className="flex flex-wrap gap-1.5">
          <Grade value="10" test size="sm" /><Grade value="7" size="sm" /><Grade value="92%" size="sm" /><Grade value="6" size="sm" />
        </div>
      );
    case "tests":
      return <div className="grid gap-1.5"><Line k="ves" end={<Mark>rīt</Mark>} /><Line k="kim" /></div>;
    case "homework":
      return <div className="grid gap-1.5"><Line k="mat" end={<Mark>rīt</Mark>} /><Line k="ang" /><Line k="bio" /></div>;
    case "notices":
      return <p className="text-sm text-muted-foreground">Piektdien 7. stunda nenotiks.</p>;
  }
}

// ---- The rest: a ruled page ----

const MORE: { title: string; text: ReactNode; /** Not for phones. */ wide?: boolean }[] = [
  { title: "Statistika bez Ģimenes komplekta", text: "Vidējās saliekam no dienasgrāmatas. Ar klasi salīdzinām, ja kāds klasesbiedrs ar komplektu arī lieto lietotni." },
  { title: "Atveras uzreiz", text: "Lapas un dati tiek ielādēti, pirms tos atver, un paliek atmiņā arī pēc pārlādes." },
  { title: "Bez peles", text: "Katrai lapai ir savs taustiņš, nedēļas pāršķir ar bultiņām, un katru taustiņu var mainīt.", wide: true },
  { title: "Pasts un faili", text: "Raksti skolotājiem ar formatējumu un pielikumiem. PDF, Word dokumenti un attēli atveras turpat lietotnē." },
  { title: "Visās ierīcēs", text: <>Iestatījumi, piezīmes un saraksti seko tavam kontam. Telefonā vari lietot arī Telegramā: <a href={TELEGRAM} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">@eklaseuibot</a>.</> },
];

function More() {
  const lines = useSeen<HTMLDListElement>();
  const phone = useMedia(PHONE);
  return (
    <section className={cn(WRAP, "pb-32 max-[899px]:pb-20")}>
      <h2 className={s.h2}>Un vēl</h2>
      <dl ref={lines} className={cn(s.lines, "mt-10 border-t-2 border-foreground/80 dark:border-foreground/40")}>
        {MORE.filter((f) => !(phone && f.wide)).map((f, i) => (
          <div key={f.title} style={nth(i)} className={cn(s.ruled, "grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-baseline gap-12 py-6 max-[899px]:grid-cols-1 max-[899px]:gap-1.5 max-[899px]:py-5 min-[1180px]:gap-20")}>
            <dt className="text-[length:var(--t-lg)] leading-tight font-semibold tracking-[-0.02em]">{f.title}</dt>
            <dd className="max-w-[40rem] text-lg text-muted-foreground max-[899px]:text-base">{f.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
