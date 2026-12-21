// "Izskats": theme gallery with live preview, custom theme editor, text size, corner radius. Everything applies at once
// and lives on this device (src/lib/theme.ts).
import { Paintbrush } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { DARK_SUBJECTS, LIGHT_SUBJECTS, contrast, mix, resetAppearance, setAppearance, themeById, useAppearance, type Radius, type Theme, type ThemeColors } from "../../lib/theme";
import { THEMES } from "../../lib/themes";
import { Button, Segmented, Switch } from "../../ui/Controls";
import { Modal } from "../../ui/Modal";
import { SettingRow } from "./Settings";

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
const FIELDS: { key: Exclude<keyof ThemeColors, "subjects" | "surface2">; label: string }[] = [
  { key: "bg", label: "Fons" },
  { key: "surface", label: "Kartes" },
  { key: "text", label: "Teksts" },
  { key: "sub", label: "Otrs teksts" },
  { key: "accent", label: "Akcents" },
  { key: "hl", label: "Marķieris" },
  { key: "red", label: "Sarkanā" },
  { key: "green", label: "Zaļā" },
  { key: "blue", label: "Zilā" },
  { key: "yellow", label: "Dzeltenā" },
];

const selectCls = "h-11 w-full rounded-md border bg-background px-3 text-base text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function AppearanceSetting({ open, onOpen, onClose }: { open: boolean; onOpen: () => void; onClose: () => void }) {
  const a = useAppearance();
  const name = a.theme === "auto" ? "Automātiski" : a.theme === "custom" ? a.custom.name : (themeById(a.theme)?.name ?? "—");
  return (
    <>
      <SettingRow icon={Paintbrush} label="Izskats" value={name} onClick={onOpen} />
      <Modal open={open} onClose={onClose} size="lg" title="Izskats" description="Tēma, teksta lielums un stūri. Izmaiņas redzamas uzreiz un glabājas tikai šajā ierīcē." footer={<Button onClick={resetAppearance}>Atiestatīt izskatu</Button>}>
        <Body />
      </Modal>
    </>
  );
}

function Body() {
  const a = useAppearance();
  const [filter, setFilter] = useState<Filter>("all");
  const light = themeById(a.light) ?? THEMES[0];
  const dark = themeById(a.dark) ?? THEMES[1];
  const shown = THEMES.filter((t) => filter === "all" || (filter === "dark") === t.dark);
  const current = a.theme === "auto" ? null : a.theme === "custom" ? a.custom : themeById(a.theme);
  const hasSubjects = a.theme === "auto" ? !!(light.c.subjects || dark.c.subjects) : !!current?.c.subjects;

  return (
    <div className="grid gap-6">
      {/* Display options first: below the long theme gallery they were easy to miss. */}
      <section className="grid justify-items-start gap-2">
        <h3 className="font-semibold">Teksta lielums</h3>
        <Segmented label="Teksta lielums" value={String(a.scale)} onChange={(v) => setAppearance({ scale: Number(v) })} options={SCALES} />
      </section>

      <section className="grid justify-items-start gap-2">
        <h3 className="font-semibold">Stūri</h3>
        <Segmented<Radius> label="Stūri" value={a.radius} onChange={(radius) => setAppearance({ radius })} options={RADII} />
      </section>

      <section>
        <Switch checked={a.themeSubjects} onChange={(themeSubjects) => setAppearance({ themeSubjects })} label="Priekšmetu krāsas no tēmas" hint={hasSubjects ? "Priekšmetu punkti un joslas ņem krāsas no izvēlētās tēmas." : "Izvēlētajai tēmai nav savu priekšmetu krāsu, tāpēc tiek lietotas parastās."} />
      </section>

      <hr />

      <section className="grid gap-3" aria-labelledby="ap-theme">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="ap-theme" className="font-semibold">Tēma</h3>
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
        <div role="radiogroup" aria-labelledby="ap-theme" className="grid grid-cols-2 gap-3 sm:grid-cols-3 min-[760px]:grid-cols-4">
          <Card checked={a.theme === "auto"} onSelect={() => setAppearance({ theme: "auto" })} name="Automātiski" hint="kā sistēmai">
            <Preview theme={light} />
            <div className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">
              <Preview theme={dark} />
            </div>
          </Card>
          {shown.map((t) => (
            <Card key={t.id} checked={a.theme === t.id} onSelect={() => setAppearance({ theme: t.id })} name={t.name}>
              <Preview theme={t} />
            </Card>
          ))}
          <Card checked={a.theme === "custom"} onSelect={() => setAppearance({ theme: "custom" })} name="Sava…" hint={a.custom.name}>
            <Preview theme={a.custom} />
          </Card>
        </div>
      </section>

      {a.theme === "auto" && (
        <section className="grid gap-3 sm:grid-cols-2" aria-label="Automātiskā tēma">
          <Pick label="Gaišajā režīmā" value={a.light} onChange={(light) => setAppearance({ light })} themes={THEMES.filter((t) => !t.dark)} />
          <Pick label="Tumšajā režīmā" value={a.dark} onChange={(dark) => setAppearance({ dark })} themes={THEMES.filter((t) => t.dark)} />
        </section>
      )}

      {a.theme === "custom" && <CustomEditor />}
    </div>
  );
}

/** One selectable card; a real radio input underneath, so arrow keys and screen readers work natively. */
function Card({ checked, onSelect, name, hint, children }: { checked: boolean; onSelect: () => void; name: string; hint?: string; children: ReactNode }) {
  return (
    <label className="group relative grid cursor-pointer gap-1.5 rounded-lg p-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-ring">
      <input type="radio" name="theme" checked={checked} onChange={onSelect} className="peer sr-only" />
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
  const dots = (c.subjects?.length === 12 ? c.subjects : dark ? DARK_SUBJECTS : LIGHT_SUBJECTS).filter((_, i) => i % 3 === 0);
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

function CustomEditor() {
  const { custom } = useAppearance();
  const set = (patch: Partial<Theme>) => setAppearance({ custom: { ...custom, ...patch } });
  const setColor = (key: string, v: string) => set({ c: { ...custom.c, [key]: v } });
  const low = contrast(custom.c.text, custom.c.bg) < 4.5 || contrast(custom.c.text, custom.c.surface) < 4.5;
  return (
    <section className="grid gap-4 rounded-lg border p-3" aria-label="Sava tēma">
      <h3 className="font-semibold">Sava tēma</h3>
      <label className="grid gap-1.5 text-sm font-medium">
        Sākt no tēmas
        <select
          className={selectCls}
          value=""
          onChange={(e) => {
            const t = themeById(e.target.value);
            if (t) set({ dark: t.dark, c: { ...t.c } });
          }}
        >
          <option value="" disabled>
            Izvēlieties…
          </option>
          {THEMES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
        {FIELDS.map((f) => (
          <label key={f.key} className="flex min-h-11 items-center gap-3 text-sm">
            <input type="color" value={custom.c[f.key]} onChange={(e) => setColor(f.key, e.target.value)} className="size-9 shrink-0 cursor-pointer rounded-md border bg-transparent p-0.5" />
            {f.label}
          </label>
        ))}
      </div>
      <Switch checked={custom.dark} onChange={(dark) => set({ dark })} label="Tumša" hint="Ietekmē ēnas, ārējo izskatu un sistēmas elementus." />
      {low && (
        <p role="status" className="text-sm text-destructive">
          Teksta un fona kontrasts ir zems, tekstu būs grūti lasīt.
        </p>
      )}
    </section>
  );
}

