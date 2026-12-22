import { ChartNoAxesColumn, Check, FileText, Keyboard, LockOpen, Mail, Palette, Send, Zap } from "lucide-react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/utils";
import { setAppearance, themeById, tokens, useAppearance, type Theme } from "../lib/theme";
import { THEMES } from "../lib/themes";
import { Segmented } from "../ui/Controls";
import { LOGIN_FIELD } from "./Login";
import { NAV } from "./nav";
import { APP_NAME, BrandMark } from "./Shell";
import s from "./Landing.module.css";

/**
 * The signed-out page on desktop browsers (Login shows it; phones and Telegram get the form alone): what the app is,
 * with parts to try before signing in. The theme picker really changes the theme (and keeps it), the board switches
 * between the Today presets, and number keys light up the pages they open.
 */
export default function Landing({ form }: { form: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex h-16 max-w-[1160px] items-center gap-3 px-10">
        <BrandMark />
        <span className="font-semibold">{APP_NAME}</span>
        <button type="button" onClick={toForm} className="ml-auto h-10 rounded-md px-4 font-semibold text-primary hover:bg-accent">
          Pieslēgties
        </button>
      </header>

      <section className="border-y" style={GRID}>
        <div className="mx-auto grid max-w-[1160px] grid-cols-[minmax(0,1fr)_380px] items-center gap-12 px-10 py-16 min-[1180px]:gap-20 min-[1180px]:py-24">
          <div>
            <h1 className={s.hero}>E-klase, tikai ātrāka un skaistāka</h1>
            <p className="mt-6 max-w-[36rem] text-lg text-muted-foreground">
              Neoficiāls E-klases klients skolēniem un vecākiem. Stundas, mājasdarbi, atzīmes un pasts vienuviet, ar tēmām, pielāgojamu sākumlapu un īsinājumtaustiņiem.
            </p>
            <ul className="mt-12 grid max-w-[40rem] grid-cols-2 gap-x-10 gap-y-6">
              <Point
                icon={<LockOpen />}
                title="Atzīmju statistika bez Ģimenes komplekta"
                text="Vidējās saliekam no dienasgrāmatas. Ar klasi salīdzinām, ja kāds klasesbiedrs ar komplektu arī lieto lietotni."
              />
              <Point icon={<Zap />} title="Atveras uzreiz" text="Dati ir gatavi, pirms tu tos atver." />
              <Point icon={<Palette />} title={`${THEMES.length} tēmas`} text="Gaišas, tumšas vai paša veidota." />
              <Point icon={<Keyboard />} title="Īsinājumtaustiņi" text="Visa lietotne bez peles." />
            </ul>
          </div>
          {form}
        </div>
      </section>

      <Themes />
      <Board />
      <FastAndKeys />
      <More />

      <footer className="border-t">
        <p className="mx-auto max-w-[1160px] px-10 py-8 text-sm text-muted-foreground">
          Neoficiāls E-klases klients. Parole tiek nosūtīta tikai uz auth.e-klase.lv, un lietotne E-klasē neko nemaina, izņemot vēstules, ko tu pats nosūti.
        </p>
      </footer>
    </div>
  );
}

function toForm() {
  const el = document.getElementById(LOGIN_FIELD);
  el?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  el?.focus({ preventScroll: true });
}

/** Squared paper behind the hero, fainter than the login screen's so the headline stays in front. */
const GRID = { backgroundImage: "linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px)", backgroundSize: "var(--grid-size) var(--grid-size)", "--grid-line": "color-mix(in srgb, var(--rule) 25%, transparent)" } as CSSProperties;

/** A short feature: icon and title, one line under it. `ruled` puts it on the exercise-book rule (the "Un vēl" list). */
function Point({ icon, title, text, ruled }: { icon: ReactNode; title: string; text: ReactNode; ruled?: boolean }) {
  return (
    <li className={cn(ruled && "border-t-2 border-foreground/80 pt-3 dark:border-foreground/40")}>
      <p className="flex items-start gap-2 font-semibold [&_svg]:mt-[3px] [&_svg]:size-[18px] [&_svg]:shrink-0 [&_svg]:text-primary">
        {icon}
        {title}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
    </li>
  );
}

function Section({ title, text, children, aside }: { title: string; text: ReactNode; children?: ReactNode; aside?: ReactNode }) {
  return (
    <section className="mx-auto max-w-[1160px] px-10 py-20 min-[1180px]:py-28">
      <div className={cn(aside && "grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-center gap-16")}>
        <div className={cn(!aside && "max-w-[40rem]")}>
          <h2 className={s.h2}>{title}</h2>
          <p className="mt-4 text-lg text-muted-foreground">{text}</p>
          {aside && children}
        </div>
        {aside}
      </div>
      {!aside && children}
    </section>
  );
}

// ---- Themes: the page itself changes ----

const PICKS = ["paper", "ink", "nord", "catppuccin-latte", "rose-pine", "sakura", "gruvbox-dark", "sepia", "terminal"];

/** A theme's tokens as CSS variables, so a preview inside the page wears that theme. */
const scoped = (t: Theme) => Object.fromEntries(Object.entries(tokens(t)).map(([k, v]) => [`--${k}`, v])) as CSSProperties;

function Themes() {
  const current = useAppearance().theme;
  const picks = PICKS.map(themeById).filter((t): t is Theme => !!t);
  return (
    <Section
      title="Izvēlies savas krāsas"
      text={`Klikšķini uz tēmas, un šī lapa pārkrāsosies uzreiz. Izvēle paliks arī pēc pieslēgšanās. Iestatījumos ir vēl ${THEMES.length - picks.length} tēmas, teksta izmērs, stūru noapaļojums un iespēja izveidot savu tēmu.`}
    >
      <ul className="mt-12 grid grid-cols-5 gap-x-5 gap-y-8">
        <li>
          <ThemeButton label="Automātiski" note="seko sistēmai" selected={current === "auto"} onClick={() => setAppearance({ theme: "auto" })}>
            <span className="grid h-full grid-cols-2">
              <Preview t={THEMES[0]} />
              <Preview t={THEMES[1]} />
            </span>
          </ThemeButton>
        </li>
        {picks.map((t) => (
          <li key={t.id}>
            <ThemeButton label={t.name} note={t.dark ? "tumša" : "gaiša"} selected={current === t.id} onClick={() => setAppearance({ theme: t.id })}>
              <Preview t={t} />
            </ThemeButton>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function ThemeButton({ label, note, selected, onClick, children }: { label: string; note: string; selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className="group block w-full rounded-xl text-left">
      <span className={cn("block aspect-[4/3] overflow-hidden rounded-xl ring-1 ring-border group-hover:ring-2 group-hover:ring-input", selected && "ring-2! ring-primary! ring-offset-[3px] ring-offset-background")}>
        {children}
      </span>
      <span className="mt-3 flex items-center gap-1.5 font-semibold">
        {label}
        {selected && <Check aria-hidden size={16} className="text-primary" />}
      </span>
      <span className="block text-sm text-muted-foreground">{note}</span>
    </button>
  );
}

/** A tiny app screen drawn in theme `t`: the rail, a lesson card with a highlighted test, grade chips, a button. */
function Preview({ t }: { t: Theme }) {
  return (
    <span aria-hidden className="flex h-full gap-[6%] bg-background p-[8%]" style={scoped(t)}>
      <span className="flex w-[10%] flex-col gap-[12%]">
        <span className="aspect-square rounded-[30%] bg-primary" />
        <span className="h-[4px] rounded-full bg-muted-foreground/50" />
        <span className="h-[4px] rounded-full bg-muted-foreground/50" />
        <span className="h-[4px] rounded-full bg-muted-foreground/50" />
      </span>
      <span className="flex flex-1 flex-col gap-[8%]">
        <span className="h-[7%] w-1/2 shrink-0 rounded-full bg-foreground" />
        <span className="flex flex-1 flex-col justify-center gap-[12%] rounded-[6px] bg-card px-[9%] ring-1 ring-border">
          <span className="flex items-center gap-[6%]">
            <span className="size-[6px] shrink-0 rounded-full bg-(--s-0)" />
            <span className="h-[5px] w-3/5 rounded-full bg-foreground/80" />
          </span>
          <span className="h-[7px] w-4/5 rounded-[2px] bg-urgent" />
          <span className="flex gap-[6%]">
            {["g-top", "g-good", "g-mid", "g-low"].map((g) => (
              <span key={g} className="h-[9px] flex-1 rounded-[3px]" style={{ background: `var(--${g})` }} />
            ))}
          </span>
        </span>
        <span className="h-[12%] w-2/5 shrink-0 self-end rounded-[4px] bg-primary" />
      </span>
    </span>
  );
}

// ---- Today board: the four presets, drawn as blocks ----

const BLOCK_NAMES = { now: "Tagad un pēc tam", homework: "Mājasdarbi", grades: "Pēdējās atzīmes", tests: "Pārbaudes darbi", notices: "Ņem vērā", day: "Dienas stundas" };
type Mini = { type: keyof typeof BLOCK_NAMES; span: number };
// Mirrors PRESETS in features/today/layout/store.ts (copied, so the login screen doesn't load the Today page's code).
const PRESETS: { id: string; name: string; description: string; columns: number; gap: number; blocks: Mini[] }[] = [
  { id: "classic", name: "Klasisks", description: "Kas tagad, uzdevumi un atzīmes blakus, visa diena apakšā.", columns: 3, gap: 12,
    blocks: [{ type: "homework", span: 1 }, { type: "grades", span: 1 }, { type: "tests", span: 1 }, { type: "notices", span: 1 }, { type: "day", span: 2 }] },
  { id: "focus", name: "Fokuss", description: "Tikai šī brīža stunda un dienas plāns.", columns: 1, gap: 18,
    blocks: [{ type: "now", span: 0 }, { type: "day", span: 0 }] },
  { id: "compact", name: "Kompakts", description: "Viss vienā ekrānā: īsi saraksti trīs kolonnās.", columns: 3, gap: 8,
    blocks: [{ type: "now", span: 0 }, { type: "homework", span: 1 }, { type: "tests", span: 1 }, { type: "grades", span: 1 }, { type: "day", span: 2 }, { type: "notices", span: 1 }] },
  { id: "student", name: "Mācības", description: "Uzdevumi un pārbaudes darbi pirmajā vietā.", columns: 2, gap: 12,
    blocks: [{ type: "now", span: 0 }, { type: "homework", span: 1 }, { type: "tests", span: 1 }, { type: "day", span: 0 }, { type: "grades", span: 1 }, { type: "notices", span: 1 }] },
];

function Board() {
  const [id, setId] = useState(PRESETS[0].id);
  const preset = PRESETS.find((p) => p.id === id)!;
  // Blocks glide to their new places (view transitions), unless reduced motion is on or the browser lacks them.
  const choose = (next: string) => {
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (!doc.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return setId(next);
    doc.startViewTransition(() => flushSync(() => setId(next)));
  };
  return (
    <div className="border-y bg-muted/60">
      <Section
        title="Sākumlapa, kā tev ērtāk"
        text="Šodienas lapa sastāv no blokiem: stundas, mājasdarbi, atzīmes, pārbaudes darbi, pasts, kavējumi, pulkstenis, piezīmes, darāmo darbu saraksti un citi. Tavas piezīmes un saraksti ir redzami visās tavās ierīcēs. Velc tos citā secībā, maini izskatu, platumu un kolonnu skaitu, vai sāc no gatava izkārtojuma."
        aside={
          // Every preset is laid out in the same cell, the others hidden, so the frame keeps the tallest one's height
          // and the page doesn't jump when switching; a shorter one's rows stretch to fill it.
          <div className="grid rounded-xl bg-background p-5 shadow-(--shadow-pop) ring-1 ring-border">
            {PRESETS.map((p) => (
              <div key={p.id} aria-hidden={p.id !== id} className={cn("col-start-1 row-start-1 grid", p.id !== id && "invisible")} style={{ gridTemplateColumns: `repeat(${p.columns}, minmax(0, 1fr))`, gap: p.gap }}>
                {p.blocks.map((b) => (
                  <MiniBlock key={b.type} b={b} cols={p.columns} shown={p.id === id} />
                ))}
              </div>
            ))}
          </div>
        }
      >
        <div className="mt-8">
          <Segmented label="Izkārtojums" value={id} onChange={choose} options={PRESETS.map((p) => ({ value: p.id, label: p.name }))} />
          <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">{preset.description}</p>
        </div>
      </Section>
    </div>
  );
}

const SUBJ = ["--s-0", "--s-1", "--s-4", "--s-7", "--s-9", "--s-2"];
const bar = (w: string, cls = "bg-foreground/15") => <span className={cn("block h-[6px] rounded-full", cls)} style={{ width: w }} />;
const dot = (i: number) => <span className="size-[7px] shrink-0 rounded-full" style={{ background: `var(${SUBJ[i % SUBJ.length]})` }} />;

function MiniBlock({ b, cols, shown }: { b: Mini; cols: number; shown: boolean }) {
  const span = b.span === 0 ? cols : Math.min(b.span, cols);
  return (
    <div className="flex flex-col rounded-lg bg-card p-3 ring-1 ring-border" style={{ gridColumn: `span ${span}`, viewTransitionName: shown ? `mini-${b.type}` : "none" } as CSSProperties}>
      <p className="mb-2.5 truncate border-b-2 border-foreground/70 pb-1.5 text-xs font-semibold dark:border-foreground/40">{BLOCK_NAMES[b.type]}</p>
      <MiniBody type={b.type} />
    </div>
  );
}

function MiniBody({ type }: { type: Mini["type"] }) {
  switch (type) {
    case "now":
      return (
        <div className="grid grid-cols-2 gap-2">
          {[0, 1].map((i) => (
            <div key={i} className={cn("grid gap-1.5 rounded-md p-2", i === 0 ? "bg-primary/10" : "bg-muted")}>
              <span className="flex items-center gap-1.5">{dot(i)}{bar("60%", "bg-foreground/60")}</span>
              {bar("40%")}
            </div>
          ))}
        </div>
      );
    case "day":
      return (
        <div className="flex flex-1 gap-1.5">
          {SUBJ.map((v, i) => (
            <span key={v} className="min-h-9 flex-1 rounded-[4px] border-l-[3px] bg-muted" style={{ borderColor: `var(${v})`, opacity: i < 2 ? 0.5 : 1 }} />
          ))}
        </div>
      );
    case "grades":
      return (
        <div className="flex gap-1.5">
          {["top", "good", "top", "mid", "good"].map((g, i) => (
            <span key={i} className="h-5 max-w-6 flex-1 rounded-[5px]" style={{ background: `color-mix(in srgb, var(--g-${g}) 20%, transparent)`, boxShadow: `inset 0 0 0 1.5px var(--g-${g})` }} />
          ))}
        </div>
      );
    case "tests":
      return (
        <div className="grid gap-2">
          <span className="flex items-center gap-1.5">{dot(2)}<span className="h-[7px] w-3/4 rounded-[2px] bg-urgent" /></span>
          <span className="flex items-center gap-1.5">{dot(3)}{bar("55%")}</span>
        </div>
      );
    default: {
      const n = type === "notices" ? 2 : 3;
      return (
        <div className="grid gap-2">
          {Array.from({ length: n }, (_, i) => (
            <span key={i} className="flex items-center gap-1.5">{dot(i + (type === "notices" ? 4 : 0))}{bar(`${75 - i * 15}%`)}</span>
          ))}
        </div>
      );
    }
  }
}

// ---- Speed and keyboard ----

const KEYS = [
  { key: "ArrowLeft", label: "←", text: "Iepriekšējā nedēļa" },
  { key: "ArrowRight", label: "→", text: "Nākamā nedēļa" },
  { key: "t", label: "T", text: "Atpakaļ uz šodienu" },
  { key: "?", label: "?", text: "Visi īsinājumtaustiņi" },
];

function FastAndKeys() {
  const [pressed, setPressed] = useState<string | null>(null);
  // Try it here: a number key lights up the page it opens in the app, the other keys their row.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || t.closest("input, textarea, select, [contenteditable=true], [role=tab]")) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (KEYS.some((x) => x.key === k) || (/^[1-9]$/.test(k) && Number(k) <= NAV.length)) setPressed(k);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <section className="mx-auto grid max-w-[1160px] grid-cols-2 items-center gap-16 px-10 py-20 min-[1180px]:py-28">
      <div>
        <h2 className={s.h2}>Ātra kā lietotne</h2>
        <p className="mt-4 text-lg text-muted-foreground">
          Lapas un dati tiek ielādēti, pirms tos atver, un paliek atmiņā arī pēc pārlādes. Atver dienasgrāmatu, un šīs nedēļas stundas jau ir uz ekrāna, kamēr fonā ienāk jaunākais.
        </p>
        <h2 className={cn(s.h2, "mt-16")}>Bez peles</h2>
        <p className="mt-4 text-lg text-muted-foreground">
          Katrai lapai ir savs taustiņš, nedēļas pāršķir ar bultiņām, un katru taustiņu var mainīt iestatījumos. Izmēģini tepat: nospied ciparu no 1 līdz {NAV.length}.
        </p>
      </div>

      <div className="rounded-xl bg-card p-2 shadow-(--shadow-pop) ring-1 ring-border">
        <ul>
          {NAV.map((n, i) => (
            <KeyRow key={n.to} k={String(i + 1)} label={n.label} lit={pressed === String(i + 1)} />
          ))}
        </ul>
        <ul className="mt-2 border-t pt-2">
          {KEYS.map((k) => (
            <KeyRow key={k.key} k={k.label} label={k.text} lit={pressed === k.key} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function KeyRow({ k, label, lit }: { k: string; label: string; lit: boolean }) {
  return (
    <li className={cn("flex h-10 items-center gap-3 rounded-md px-3", lit && "bg-urgent text-urgent-foreground")}>
      <kbd className="grid h-7 min-w-7 place-items-center rounded-md border border-b-[3px] border-input bg-background px-1.5 font-sans text-sm font-semibold text-foreground">{k}</kbd>
      <span className={cn("text-[0.9375rem]", lit ? "font-semibold" : "text-muted-foreground")}>{label}</span>
    </li>
  );
}

// ---- The rest ----

const MORE = [
  { icon: <ChartNoAxesColumn />, title: "Atzīmes ar aprēķinu", text: "Vidējās ar svariem, kā tās mainījušās, klases salīdzinājums un kalkulators, kāda atzīme vajadzīga." },
  { icon: <Mail />, title: "Pasts", text: "Lasi un raksti vēstules skolotājiem ar formatējumu un pielikumiem." },
  { icon: <FileText />, title: "Faili turpat", text: "PDF, Word dokumenti un attēli atveras lietotnē, ar tuvināšanu." },
  { icon: <Send />, title: "Arī Telegramā", text: <>Tā pati lietotne darbojas kā Telegram Mini App: atver <a href="https://t.me/eklaseuibot" target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">@eklaseuibot</a>.</> },
];

function More() {
  return (
    <div className="border-t bg-muted/60">
      <section className="mx-auto max-w-[1160px] px-10 py-20">
        <h2 className={s.h2}>Un vēl</h2>
        <ul className="mt-10 grid grid-cols-4 gap-8">
          {MORE.map((f) => (
            <Point key={f.title} icon={f.icon} title={f.title} text={f.text} ruled />
          ))}
        </ul>
        <p className="mt-14">
          <button type="button" onClick={toForm} className="h-11 rounded-md bg-primary px-6 font-semibold text-primary-foreground hover:bg-primary/90">
            Pieslēgties ar E-klases kontu
          </button>
        </p>
      </section>
    </div>
  );
}
