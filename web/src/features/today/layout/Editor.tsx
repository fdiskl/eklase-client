// Arranging the Today board: the bar on top while arranging, a block's settings, the block gallery and the page layout.
import { Check, Copy, LayoutTemplate, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useId } from "react";
import { cn } from "@/lib/utils";
import { Button, Segmented, Switch } from "../../../ui/Controls";
import { Modal } from "../../../ui/Modal";
import { BLOCKS, blockDef, optionOf } from "./registry";
import { BlockView } from "./Board";
import { PRESETS, type Preset } from "./store";
import type { BlockDef, BlockInstance, Frame, Layout, OptionDef, Show } from "./types";

/** Sticky bar while arranging. */
export function EditBar({ onAdd, onLayout, onReset, onDone }: { onAdd: () => void; onLayout: () => void; onReset: () => void; onDone: () => void }) {
  return (
    <div className="sticky top-[env(safe-area-inset-top)] z-30 -mx-4 before:absolute before:inset-x-0 before:bottom-full before:h-[env(safe-area-inset-top)] before:bg-background mb-6 flex flex-wrap items-center gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur min-[900px]:-mx-8 min-[900px]:px-8">
      <p className="mr-auto hidden text-sm text-muted-foreground min-[1000px]:block">Velc blokus aiz roktura, spied uz bloka, lai mainītu tā izskatu.</p>
      <Button onClick={onAdd} aria-label="Pievienot bloku">
        <Plus aria-hidden size={18} /> <span className="max-[479px]:hidden">Pievienot</span>
      </Button>
      <Button onClick={onLayout} aria-label="Izkārtojums">
        <LayoutTemplate aria-hidden size={18} /> <span className="max-[479px]:hidden">Izkārtojums</span>
      </Button>
      <Button variant="icon" aria-label="Atjaunot sākotnējo" title="Atjaunot sākotnējo" onClick={onReset}>
        <RotateCcw aria-hidden size={18} />
      </Button>
      <Button variant="primary" className="max-[999px]:ml-auto" onClick={onDone}>
        <Check aria-hidden size={18} /> Gatavs
      </Button>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
    </div>
  );
}

const INPUT = "min-h-11 w-full rounded-lg bg-card px-3 py-2 ring-1 ring-input outline-none focus-visible:ring-2 focus-visible:ring-ring";

function spanChoices(columns: number) {
  if (columns === 0) return [{ value: "1", label: "Kolonna" }, { value: "0", label: "Visa rinda" }];
  if (columns === 1) return [{ value: "0", label: "Visa rinda" }];
  return [...Array.from({ length: columns - 1 }, (_, i) => ({ value: String(i + 1), label: i === 0 ? "1 kolonna" : `${i + 1} kolonnas` })), { value: "0", label: "Visa rinda" }];
}

/** A block's settings: look (variant), size, frame, where it shows, its own options. */
export function BlockSettings({ block, columns, onChange, onClose, onRemove, onDuplicate }: { block: BlockInstance | null; columns: number; onChange: (patch: Partial<BlockInstance>) => void; onClose: () => void; onRemove: () => void; onDuplicate: () => void }) {
  const def = block && blockDef(block.type);
  const id = useId();
  return (
    <Modal
      open={!!def}
      onClose={onClose}
      title={def?.name ?? ""}
      description={def?.description}
      footer={
        <div className="flex w-full flex-wrap gap-2">
          <Button className="text-destructive" onClick={onRemove}>
            <Trash2 aria-hidden size={17} /> Noņemt
          </Button>
          <Button onClick={onDuplicate}>
            <Copy aria-hidden size={17} /> Dublēt
          </Button>
          <Button variant="primary" className="ml-auto" onClick={onClose}>
            Gatavs
          </Button>
        </div>
      }
    >
      {def && block && (
        <div className="grid gap-6">
          {/* What the block looks like with these settings, so the change is visible while choosing. */}
          <section aria-label="Priekšskatījums" className="-mx-1 rounded-xl bg-background p-3 ring-1 ring-border">
            <div inert className="pointer-events-none max-h-44 overflow-hidden select-none min-[640px]:max-h-64">
              <BlockView block={block} editing />
            </div>
          </section>
          {def.variants.length > 1 && (
            <fieldset className="grid gap-2">
              <legend className="mb-2 font-medium">Izskats</legend>
              <div className="grid gap-2 min-[480px]:grid-cols-2">
                {def.variants.map((v) => (
                  <label key={v.id} className="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 ring-1 ring-border hover:bg-accent has-checked:bg-primary/8 has-checked:ring-2 has-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-ring">
                    <input type="radio" name={`${id}-v`} className="mt-1 accent-(--accent)" checked={block.variant === v.id} onChange={() => onChange({ variant: v.id })} />
                    <span className="grid">
                      <span className="font-semibold">{v.name}</span>
                      {v.description && <span className="text-sm text-muted-foreground">{v.description}</span>}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {!def.headless && (
            <Field label="Virsraksts">
              <input className={INPUT} aria-label="Virsraksts" value={block.title ?? ""} placeholder={def.name} onChange={(e) => onChange({ title: e.target.value })} />
            </Field>
          )}

          {(def.options ?? []).filter((o) => !(o.kind === "text" && o.hidden)).map((o) => (
            <OptionField key={o.key} o={o} value={optionOf(def, block, o.key)} onChange={(v) => onChange({ options: { ...block.options, [o.key]: v } })} />
          ))}

          {columns !== 1 && (
            <Field label="Platums" hint="Platā ekrānā. Telefonā bloki vienmēr ir visā platumā.">
              <Segmented label="Platums" value={block.span === 0 || (columns === 0 ? block.span > 1 : block.span >= columns) ? "0" : String(block.span)} onChange={(v) => onChange({ span: Number(v) })} options={spanChoices(columns)} />
            </Field>
          )}

          {!def.headless && <Field label="Rāmis">
            <Segmented<Frame>
              label="Rāmis"
              value={block.frame ?? "rule"}
              onChange={(frame) => onChange({ frame })}
              options={[
                { value: "rule", label: "Līnija" },
                { value: "card", label: "Kartīte" },
                { value: "bare", label: "Bez virsraksta" },
              ]}
            />
          </Field>}

          <Field label="Rādīt">
            <Segmented<Show>
              label="Rādīt"
              value={block.show ?? "all"}
              onChange={(show) => onChange({ show })}
              options={[
                { value: "all", label: "Visur" },
                { value: "phone", label: "Telefonā" },
                { value: "wide", label: "Datorā" },
              ]}
            />
          </Field>

          {def.fold && <Switch checked={block.fold ?? true} onChange={(fold) => onChange({ fold })} label="Telefonā sakļauts" hint="Rāda tikai virsrakstu; pieskaries, lai atvērtu." />}
        </div>
      )}
    </Modal>
  );
}

function OptionField({ o, value, onChange }: { o: OptionDef; value: unknown; onChange: (v: unknown) => void }) {
  if (o.kind === "toggle") return <Switch checked={!!value} onChange={onChange} label={o.label} hint={o.hint} />;
  if (o.kind === "text")
    return (
      <Field label={o.label} hint={o.hint}>
        {o.multiline ? (
          <textarea className={cn(INPUT, "min-h-28")} aria-label={o.label} value={String(value ?? "")} placeholder={o.placeholder} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input className={INPUT} aria-label={o.label} value={String(value ?? "")} placeholder={o.placeholder} onChange={(e) => onChange(e.target.value)} />
        )}
      </Field>
    );
  if (o.kind === "number")
    return (
      <Field label={o.label} hint={o.hint}>
        <input type="number" aria-label={o.label} className={cn(INPUT, "w-32")} min={o.min} max={o.max} step={o.step ?? 1} value={Number(value)} onChange={(e) => e.target.value !== "" && onChange(Math.min(o.max, Math.max(o.min, Number(e.target.value))))} />
      </Field>
    );
  return (
    <Field label={o.label} hint={o.hint}>
      {o.choices.length <= 5 ? (
        <Segmented label={o.label} value={String(value)} onChange={(v) => onChange(typeof o.default === "number" ? Number(v) : v)} options={o.choices.map((c) => ({ value: String(c.value), label: c.label }))} />
      ) : (
        <select className={INPUT} aria-label={o.label} value={String(value)} onChange={(e) => onChange(typeof o.default === "number" ? Number(e.target.value) : e.target.value)}>
          {o.choices.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

/** The block gallery. */
export function AddBlock({ open, present, onAdd, onClose }: { open: boolean; present: Set<string>; onAdd: (def: BlockDef) => void; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Pievienot bloku" description="Bloku var pievienot vairākas reizes, piemēram, ar citu izskatu." size="lg">
      <ul className="grid gap-2 min-[600px]:grid-cols-2">
        {BLOCKS.map((d) => (
          <li key={d.type}>
            <button type="button" className="flex min-h-18 w-full items-start gap-3 rounded-xl px-3.5 py-3 text-left ring-1 ring-border hover:bg-accent" onClick={() => onAdd(d)}>
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <d.icon aria-hidden size={20} />
              </span>
              <span className="grid min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="font-semibold">{d.name}</span>
                  {present.has(d.type) && <span className="text-sm text-muted-foreground">jau ir</span>}
                </span>
                <span className="text-sm text-muted-foreground">{d.description}</span>
                {d.variants.length > 1 && <span className="mt-1 text-sm text-muted-foreground">{d.variants.length} izskati</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

/** Columns, spacing and ready-made layouts. */
export function LayoutSettings({ open, layout, onChange, onPreset, onClose }: { open: boolean; layout: Layout; onChange: (l: Layout) => void; onPreset: (p: Preset) => void; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Izkārtojums">
      <div className="grid gap-6">
        <Field label="Kolonnas" hint="Platā ekrānā. Automātiski: cik ietilpst.">
          <Segmented
            label="Kolonnas"
            value={String(layout.columns)}
            onChange={(v) => onChange({ ...layout, columns: Number(v) })}
            options={[
              { value: "0", label: "Auto" },
              { value: "1", label: "1" },
              { value: "2", label: "2" },
              { value: "3", label: "3" },
              { value: "4", label: "4" },
            ]}
          />
        </Field>
        <Field label="Atstarpes">
          <Segmented<Layout["density"]>
            label="Atstarpes"
            value={layout.density}
            onChange={(density) => onChange({ ...layout, density })}
            options={[
              { value: "compact", label: "Šauras" },
              { value: "normal", label: "Parastas" },
              { value: "airy", label: "Plašas" },
            ]}
          />
        </Field>
        <section className="grid gap-2">
          <h3 className="font-medium">Gatavi izkārtojumi</h3>
          <p className="text-sm text-muted-foreground">Aizstāj pašreizējos blokus.</p>
          <ul className="grid gap-2 min-[480px]:grid-cols-2">
            {PRESETS.map((p) => (
              <li key={p.id}>
                <button type="button" className="grid min-h-16 w-full gap-0.5 rounded-xl px-3.5 py-3 text-left ring-1 ring-border hover:bg-accent" onClick={() => onPreset(p)}>
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-sm text-muted-foreground">{p.description}</span>
                  <PresetSketch layout={p.make()} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Modal>
  );
}

/** A tiny wireframe of a layout's blocks. */
function PresetSketch({ layout }: { layout: Layout }) {
  const cols = layout.columns || 3;
  return (
    <span aria-hidden className="mt-2 grid gap-1" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
      {layout.blocks.map((b) => (
        <span key={b.id} className={cn("h-3 rounded-sm bg-muted-foreground/25", b.type === "day" && "h-6", b.type === "now" && "bg-primary/40")} style={{ gridColumn: b.span === 0 || (layout.columns === 0 && b.span > 1) ? "1 / -1" : `span ${Math.min(b.span, cols)}` }} />
      ))}
    </span>
  );
}
