// "Izskats": theme gallery, the user's own themes (editor, share codes), accent and highlighter, font, text size,
// spacing, corners, page pattern and motion. Everything applies at once (src/lib/theme.ts) and follows the account.
import { Check, ClipboardPaste, Copy, Paintbrush, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { FONTS, fontById, loadFont } from "../../lib/fonts";
import {
  activeTheme, addMine, contrast, DARK_SUBJECTS, getAppearance, isMine, LIGHT_SUBJECTS, MAX_MINE, mix, parseThemeCode, resetAppearance, setAppearance, themeById, themeCode, updateMine, useAppearance,
  type Appearance, type Density, type Pattern, type Radius, type Theme, type ThemeColors,
} from "../../lib/theme";
import { THEMES } from "../../lib/themes";
import { ColorInput } from "../../ui/ColorInput";
import { Button, Segmented, Switch } from "../../ui/Controls";
import { Modal } from "../../ui/Modal";
import { INPUT } from "./Me";
import { SettingRow } from "./Settings";

type Tab = "theme" | "text" | "page";
type Filter = "all" | "dark" | "light";

const SCALES = [
  { value: "90", label: "Mazs" },
  { value: "100", label: "Parasts" },
  { value: "110", label: "Liels" },
  { value: "120", label: "Ļoti liels" },
];
const RADII: { value: Radius; label: string }[] = [
  { value: "sharp", label: "Asi" },
  { value: "normal", label: "Parasti" },
  { value: "round", label: "Apaļi" },
];
const DENSITIES: { value: Density; label: string }[] = [
  { value: "compact", label: "Blīvi" },
  { value: "normal", label: "Parasti" },
  { value: "airy", label: "Brīvi" },
];
const PATTERNS: { value: Pattern; label: string }[] = [
  { value: "none", label: "Bez raksta" },
  { value: "grid", label: "Rūtiņas" },
  { value: "lines", label: "Līnijas" },
  { value: "dots", label: "Punkti" },
];
/** Any theme can take these: `tokens()` moves the accent until it reads on that theme. */
const ACCENTS = ["#1c3fd0", "#0891b2", "#0d9488", "#16a34a", "#ca8a04", "#ea580c", "#dc2626", "#db2777", "#9333ea", "#64748b"];
const MARKERS = ["#ffd84d", "#a3e635", "#5eead4", "#7dd3fc", "#f9a8d4", "#fdba74"];
const FIELDS: { key: Exclude<keyof ThemeColors, "subjects">; label: string }[] = [
  { key: "bg", label: "Fons" },
  { key: "surface", label: "Kartes" },
  { key: "surface2", label: "Laukumi kartēs" },
  { key: "text", label: "Teksts" },
  { key: "sub", label: "Otrs teksts" },
  { key: "accent", label: "Akcents" },
  { key: "hl", label: "Marķieris" },
  { key: "green", label: "Atzīmes 9–10" },
  { key: "blue", label: "Atzīmes 7–8" },
  { key: "yellow", label: "Atzīmes 5–6" },
  { key: "red", label: "Atzīmes 1–4" },
];

const selectCls = "h-11 w-full rounded-md border bg-background px-3 text-base text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";
const subjectsOf = (t: Theme) => (t.c.subjects?.length === 12 ? t.c.subjects : t.dark ? DARK_SUBJECTS : LIGHT_SUBJECTS);
const surface2Of = (t: Theme) => t.c.surface2 ?? mix(t.c.surface, t.c.text, t.dark ? 0.07 : 0.045);

/** Offered in the dialog's footer: a toast's button can't be reached while a dialog is open. */
interface Undo {
  text: string;
  run: () => void;
}

export function AppearanceSetting({ open, onOpen, onClose }: { open: boolean; onOpen: () => void; onClose: () => void }) {
  const a = useAppearance();
  const name = a.theme === "auto" ? "Automātiski" : activeTheme(a).name;
  const [undo, setUndo] = useState<Undo | null>(null);
  const reset = () => {
    const { mine: _, ...before } = a;
    resetAppearance();
    setUndo({ text: "Izskats atiestatīts", run: () => setAppearance(before) });
  };
  const close = () => {
    setUndo(null);
    onClose();
  };
  return (
    <>
      <SettingRow icon={Paintbrush} label="Izskats" value={name} onClick={onOpen} />
      <Modal
        open={open}
        onClose={close}
        size="lg"
        title="Izskats"
        description="Izmaiņas redzamas uzreiz un seko tavam kontam arī citās ierīcēs."
        footer={
          <>
            <span role="status" className="mr-auto flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
              {undo && (
                <>
                  <span className="truncate">{undo.text}</span>
                  <button type="button" className="min-h-11 shrink-0 font-semibold text-primary hover:underline" onClick={() => (undo.run(), setUndo(null))}>
                    Atsaukt
                  </button>
                </>
              )}
            </span>
            <Button onClick={reset}>Atiestatīt izskatu</Button>
          </>
        }
      >
        <Body onUndo={setUndo} />
      </Modal>
    </>
  );
}

function Body({ onUndo }: { onUndo: (u: Undo) => void }) {
  const a = useAppearance();
  const [tab, setTab] = useState<Tab>("theme");
  return (
    <div className="grid gap-6">
      <Segmented<Tab>
        label="Izskata sadaļas"
        value={tab}
        onChange={setTab}
        options={[
          { value: "theme", label: "Krāsas" },
          { value: "text", label: "Teksts" },
          { value: "page", label: "Lapa" },
        ]}
      />
      {tab === "theme" && <ThemeTab a={a} onUndo={onUndo} />}
      {tab === "text" && <TextTab a={a} />}
      {tab === "page" && <PageTab a={a} />}
    </div>
  );
}

function Block({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-2">
      <div>
        <h3 className="font-semibold">{title}</h3>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

const GALLERY = "grid w-full grid-cols-2 gap-3 sm:grid-cols-3 min-[760px]:grid-cols-4";

// ---- Colours ----

function ThemeTab({ a, onUndo }: { a: Appearance; onUndo: (u: Undo) => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const light = themeById(a.light, a) ?? THEMES[0];
  const dark = themeById(a.dark, a) ?? THEMES[1];
  const shown = THEMES.filter((t) => filter === "all" || (filter === "dark") === t.dark);
  const active = activeTheme(a);
  const own = a.theme !== "auto" && isMine(active) ? active : null;
  const hasSubjects = a.theme === "auto" ? !!(light.c.subjects || dark.c.subjects) : !!active.c.subjects;
  const all = [...THEMES, ...a.mine];
  const full = a.mine.length >= MAX_MINE;
  const create = (t: Pick<Theme, "name" | "dark" | "c">) => {
    if (!addMine(t)) toast.error(`Vari glabāt ne vairāk kā ${MAX_MINE} savas tēmas`);
  };

  return (
    <>
      <section className="grid gap-3" aria-labelledby="ap-mine">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="ap-mine" className="font-semibold">Tavas tēmas</h3>
          <div className="flex flex-wrap gap-2">
            <ImportCode onAdd={create} disabled={full} />
            <Button disabled={full} onClick={() => create({ ...active, name: `${active.name} (mana)`, c: { ...active.c, ...(!own && a.accent && { accent: a.accent }), ...(!own && a.hl && { hl: a.hl }) } })}>
              <Plus aria-hidden size={18} /> Jauna tēma
            </Button>
          </div>
        </div>
        {a.mine.length ? (
          <div role="radiogroup" aria-labelledby="ap-mine" className={GALLERY}>
            {a.mine.map((t) => (
              <Card key={t.id} group="theme" checked={a.theme === t.id} onSelect={() => setAppearance({ theme: t.id })} name={t.name}>
                <Preview theme={t} />
              </Card>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Jauna tēma sākas kā tagadējās kopija, un tajā vari mainīt katru krāsu. Drauga tēmu vari pievienot ar kodu.</p>
        )}
        {own && <Editor key={own.id} t={own} onUndo={onUndo} />}
      </section>

      <hr />

      <section className="grid gap-3" aria-labelledby="ap-theme">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="ap-theme" className="font-semibold">Gatavās tēmas</h3>
          <Segmented<Filter>
            label="Tēmu filtrs"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Visas" },
              { value: "dark", label: "Tumšās" },
              { value: "light", label: "Gaišās" },
            ]}
          />
        </div>
        {!own && (
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <Tint title="Akcents" options={ACCENTS} value={a.accent} onChange={(accent) => setAppearance({ accent })} />
            <Tint title="Marķieris" options={MARKERS} value={a.hl} onChange={(hl) => setAppearance({ hl })} />
          </div>
        )}
        {a.theme === "auto" && (
          <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="Automātiskā tēma">
            <Pick label="Gaišajā režīmā" value={light.id} onChange={(id) => setAppearance({ light: id })} themes={all.filter((t) => !t.dark || t === light)} />
            <Pick label="Tumšajā režīmā" value={dark.id} onChange={(id) => setAppearance({ dark: id })} themes={all.filter((t) => t.dark || t === dark)} />
          </div>
        )}
        <Switch checked={a.themeSubjects} onChange={(themeSubjects) => setAppearance({ themeSubjects })} label="Priekšmetu krāsas no tēmas" hint={hasSubjects ? "Priekšmetu punkti un joslas ņem krāsas no izvēlētās tēmas." : "Izvēlētajai tēmai nav savu priekšmetu krāsu, tāpēc tiek lietotas parastās."} />
        <div role="radiogroup" aria-labelledby="ap-theme" className={GALLERY}>
          <Card group="theme" checked={a.theme === "auto"} onSelect={() => setAppearance({ theme: "auto" })} name="Automātiski" hint="kā sistēmai">
            <Preview theme={light} />
            <div className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">
              <Preview theme={dark} />
            </div>
          </Card>
          {shown.map((t) => (
            <Card key={t.id} group="theme" checked={a.theme === t.id} onSelect={() => setAppearance({ theme: t.id })} name={t.name}>
              <Preview theme={t} />
            </Card>
          ))}
        </div>
      </section>
    </>
  );
}

/** Replace one of the theme's colours: the theme's own, a few ready ones, or any. */
function Tint({ title, options, value, onChange }: { title: string; options: string[]; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <div role="group" aria-label={title} className="grid content-start gap-1">
      <span className="flex min-h-9 items-center justify-between gap-2 text-sm font-medium">
        {title}
        {value && (
          <button type="button" className="min-h-9 text-primary hover:underline pointer-coarse:min-h-11" onClick={() => onChange(null)}>
            Kā tēmā
          </button>
        )}
      </span>
      <div className="-ml-1.5 flex flex-wrap items-center">
        {options.map((c) => (
          <button key={c} type="button" aria-label={`${title} ${c}`} aria-pressed={value === c} onClick={() => onChange(c)} className="group grid size-10 place-items-center rounded-full pointer-coarse:size-11">
            <span className="size-7 rounded-full ring-1 ring-foreground/15 group-aria-pressed:ring-2 group-aria-pressed:ring-ring group-aria-pressed:ring-offset-2 group-aria-pressed:ring-offset-card" style={{ backgroundColor: c }} />
          </button>
        ))}
        <span className="ml-1.5">
          <ColorInput label="Cits" value={value && !options.includes(value) ? value : null} onChange={onChange} />
        </span>
      </div>
    </div>
  );
}

function ImportCode({ onAdd, disabled }: { onAdd: (t: Theme) => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const theme = parseThemeCode(code);
  const close = () => {
    setOpen(false);
    setCode("");
  };
  return (
    <>
      <Button disabled={disabled} onClick={() => setOpen(true)}>
        <ClipboardPaste aria-hidden size={18} /> No koda
      </Button>
      <Modal
        open={open}
        onClose={close}
        size="sm"
        title="Pievienot tēmu no koda"
        footer={
          <Button
            variant="primary"
            disabled={!theme}
            onClick={() => {
              if (theme) onAdd(theme);
              close();
            }}
          >
            Pievienot
          </Button>
        }
      >
        <div className="grid gap-4">
          <label className="grid gap-1.5">
            <span className="font-semibold">Tēmas kods</span>
            <textarea className="min-h-28 w-full rounded-lg bg-card px-3 py-2 text-base break-all ring-1 ring-input outline-none focus-visible:ring-2 focus-visible:ring-ring" value={code} onChange={(e) => setCode(e.target.value)} placeholder="NK1…" autoComplete="off" spellCheck={false} />
          </label>
          {theme && (
            <div className="grid w-44 gap-1.5">
              <span className="relative block aspect-[16/10] overflow-hidden rounded-md ring-1 ring-border">
                <Preview theme={theme} />
              </span>
              <span className="truncate text-sm font-medium">{theme.name}</span>
            </div>
          )}
          {code.trim() && !theme && <p role="status" className="text-sm text-destructive">Šis nav derīgs tēmas kods. Tas sākas ar NK1, un tam jābūt nokopētam pilnībā.</p>}
        </div>
      </Modal>
    </>
  );
}

/** Every colour of one of the user's own themes. */
function Editor({ t, onUndo }: { t: Theme; onUndo: (u: Undo) => void }) {
  const { theme } = useAppearance();
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const set = (patch: Partial<Theme>) => updateMine(t.id, patch);
  const setColor = (key: string, v: string) => set({ c: { ...t.c, [key]: v } });
  const low = contrast(t.c.text, t.c.bg) < 4.5 || contrast(t.c.text, t.c.surface) < 4.5;
  const subjects = subjectsOf(t);
  const copy = async () => {
    const c = themeCode(t);
    try {
      await navigator.clipboard.writeText(c);
      setCopied(true);
    } catch {
      setCode(c); // no clipboard access: show it to copy by hand
    }
  };
  const remove = () => {
    const { mine, light, dark } = getAppearance();
    const at = mine.findIndex((x) => x.id === t.id);
    setAppearance({ mine: mine.filter((x) => x.id !== t.id), theme: "auto" });
    onUndo({
      text: `Dzēsta: ${t.name}`,
      run: () => {
        const now = getAppearance().mine;
        setAppearance({ mine: [...now.slice(0, at), t, ...now.slice(at)].slice(0, MAX_MINE), theme, light, dark });
      },
    });
  };
  return (
    <section className="grid gap-4 rounded-lg border p-3" aria-label={`Tēma: ${t.name}`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium">
          Nosaukums
          <NameInput value={t.name} onChange={(name) => set({ name })} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Ņemt krāsas no tēmas
          <select
            className={selectCls}
            value=""
            onChange={(e) => {
              const from = themeById(e.target.value);
              if (from) set({ dark: from.dark, c: { ...from.c } });
            }}
          >
            <option value="" disabled>
              Izvēlies…
            </option>
            {THEMES.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
        {FIELDS.map((f) => (
          <Swatch key={f.key} label={f.label} value={f.key === "surface2" ? surface2Of(t) : t.c[f.key]!} onChange={(v) => setColor(f.key, v)} />
        ))}
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Priekšmetu krāsas</legend>
        <div className="flex flex-wrap gap-2">
          {subjects.map((c, i) => (
            <Swatch key={i} label={`Priekšmetu krāsa ${i + 1}`} bare value={c} onChange={(v) => set({ c: { ...t.c, subjects: subjects.map((x, j) => (j === i ? v : x)) } })} />
          ))}
        </div>
      </fieldset>
      <Switch checked={t.dark} onChange={(dark) => set({ dark })} label="Tumša" hint="Ietekmē ēnas, ārējo izskatu un sistēmas elementus." />
      {low && (
        <p role="status" className="text-sm text-destructive">
          Teksta un fona kontrasts ir zems, tekstu būs grūti lasīt.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void copy()}>
          {copied ? <Check aria-hidden size={18} /> : <Copy aria-hidden size={18} />}
          <span aria-live="polite">{copied ? "Nokopēts" : "Kopēt kodu"}</span>
        </Button>
        <Button className="text-destructive" onClick={remove}>
          <Trash2 aria-hidden size={18} /> Dzēst
        </Button>
      </div>
      {code && <textarea readOnly aria-label="Tēmas kods" className="min-h-24 w-full rounded-lg bg-card px-3 py-2 text-sm break-all ring-1 ring-input" value={code} onFocus={(e) => e.target.select()} />}
    </section>
  );
}

/** Keeps an emptied field empty while typing; the theme keeps its last name until there's a new one. */
function NameInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  return (
    <input
      className={INPUT}
      value={text}
      maxLength={40}
      autoComplete="off"
      onChange={(e) => {
        setText(e.target.value);
        if (e.target.value.trim()) onChange(e.target.value.trim());
      }}
      onBlur={() => setText(value)}
    />
  );
}

function Swatch({ label, value, onChange, bare }: { label: string; value: string; onChange: (v: string) => void; bare?: boolean }) {
  return (
    <label className={cn("flex min-h-11 items-center gap-3 text-sm", bare && "min-w-9")} title={bare ? label : undefined}>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="size-9 shrink-0 cursor-pointer rounded-md border bg-transparent p-0.5" />
      <span className={cn(bare && "sr-only")}>{label}</span>
    </label>
  );
}

// ---- Text ----

function TextTab({ a }: { a: Appearance }) {
  // Each choice is written in its own font.
  useEffect(() => FONTS.forEach(loadFont), []);
  const font = fontById(a.font);
  return (
    <>
      <Block title="Fonts">
        <div role="radiogroup" aria-label="Fonts" className={GALLERY}>
          {FONTS.map((f) => (
            <Card key={f.id} group="font" checked={font === f} onSelect={() => setAppearance({ font: f.id })} name={f.name} hint={f.hint}>
              <span aria-hidden className="absolute inset-0 grid place-content-center bg-background text-center" style={{ fontFamily: f.family }}>
                <span className="text-3xl leading-tight font-bold">Āķē</span>
                <span className="text-sm">Vidējā 8,45</span>
              </span>
            </Card>
          ))}
        </div>
      </Block>
      <Block title="Teksta lielums">
        <Segmented label="Teksta lielums" value={String(a.scale)} onChange={(v) => setAppearance({ scale: Number(v) })} options={SCALES} />
      </Block>
    </>
  );
}

// ---- Page ----

function PageTab({ a }: { a: Appearance }) {
  return (
    <>
      <Block title="Lapas raksts">
        <div role="radiogroup" aria-label="Lapas raksts" className={GALLERY}>
          {PATTERNS.map((p) => (
            <Card key={p.value} group="pattern" checked={a.pattern === p.value} onSelect={() => setAppearance({ pattern: p.value })} name={p.label}>
              <span aria-hidden data-pattern={p.value} className="absolute inset-0">
                <span className="page-paper absolute inset-0 bg-background" />
              </span>
            </Card>
          ))}
        </div>
      </Block>
      <Block title="Atstarpes" hint="Cik cieši viss salikts.">
        <Segmented<Density> label="Atstarpes" value={a.density} onChange={(density) => setAppearance({ density })} options={DENSITIES} />
      </Block>
      <Block title="Stūri">
        <Segmented<Radius> label="Stūri" value={a.radius} onChange={(radius) => setAppearance({ radius })} options={RADII} />
      </Block>
      <Switch checked={a.motion} onChange={(motion) => setAppearance({ motion })} label="Kustības" hint="Logu un pogu animācijas. Ja ierīcē tās ir ierobežotas, tās nerāda arī šeit." />
    </>
  );
}

/** One selectable card; a real radio input underneath, so arrow keys and screen readers work natively. */
function Card({ group, checked, onSelect, name, hint, children }: { group: string; checked: boolean; onSelect: () => void; name: string; hint?: string; children: ReactNode }) {
  return (
    <label className="group relative grid cursor-pointer gap-1.5 rounded-lg p-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-ring">
      <input type="radio" name={group} checked={checked} onChange={onSelect} className="peer sr-only" />
      <span className="relative block aspect-[16/10] overflow-hidden rounded-md ring-1 ring-border peer-checked:ring-2 peer-checked:ring-ring peer-checked:ring-offset-2 peer-checked:ring-offset-card">{children}</span>
      <span className="flex min-h-6 items-baseline justify-between gap-2 px-0.5 text-sm">
        <span className={cn("truncate", checked ? "font-semibold" : "font-medium")}>{name}</span>
        {hint && <span className="truncate text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

/** A miniature screen in the theme's own colours (inline styles on purpose: it shows the theme, not the current one). */
function Preview({ theme }: { theme: Theme }) {
  const { c, dark } = theme;
  const dots = subjectsOf(theme).filter((_, i) => i % 3 === 0);
  const line = mix(c.surface, c.text, dark ? 0.14 : 0.12);
  return (
    <span aria-hidden className="absolute inset-0 grid content-center p-2.5" style={{ backgroundColor: c.bg }}>
      <span className="grid gap-1.5 rounded-md p-2" style={{ backgroundColor: c.surface, boxShadow: `0 0 0 1px ${line}` }}>
        <span className="h-1.5 w-3/4 rounded-full" style={{ backgroundColor: c.text }} />
        <span className="h-1.5 w-1/2 rounded-full" style={{ backgroundColor: c.sub }} />
        <span className="mt-0.5 flex items-center gap-1">
          <span className="h-3 w-7 rounded-full" style={{ backgroundColor: c.accent }} />
          <span className="h-2.5 w-5 rounded-[2px]" style={{ backgroundColor: c.hl }} />
          <span className="ml-auto flex gap-0.5">
            {dots.map((d, i) => (
              <span key={i} className="size-2 rounded-full" style={{ backgroundColor: d }} />
            ))}
          </span>
        </span>
      </span>
    </span>
  );
}

function Pick({ label, value, onChange, themes }: { label: string; value: string; onChange: (v: string) => void; themes: Theme[] }) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      <select className={selectCls} value={value} onChange={(e) => onChange(e.target.value)}>
        {themes.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
    </label>
  );
}
