// Settings groups: a titled list of rows, each showing its current value.
import { ChevronRight, ExternalLink, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section>
      {title && <h2 className="mb-2 text-base">{title}</h2>}
      <ul className="overflow-hidden rounded-xl bg-card ring-1 ring-border [&>li]:border-b [&>li:last-child]:border-b-0">{children}</ul>
    </section>
  );
}

interface RowProps {
  icon: LucideIcon;
  label: string;
  /** Current value, on the right (wraps under the label when long). */
  value?: ReactNode;
  /** Opens the setting. */
  onClick: () => void;
}

export function SettingRow({ icon: Icon, label, value, onClick }: RowProps) {
  const inner = "flex min-h-14 w-full items-center gap-3.5 px-4 py-2.5 text-left";
  const body = (
    <>
      <Icon aria-hidden size={20} strokeWidth={1.9} className="shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4">
        <span className="font-medium">{label}</span>
        {value && <span className="min-w-0 text-sm wrap-anywhere text-muted-foreground">{value}</span>}
      </span>
      <ChevronRight aria-hidden size={18} className="shrink-0 text-muted-foreground" />
    </>
  );
  return (
    <li>
      <button type="button" className={`${inner} hover:bg-accent focus-visible:-outline-offset-2`} aria-haspopup="dialog" onClick={onClick}>
        {body}
      </button>
    </li>
  );
}

/** A setting that is just on/off: the switch sits in the row itself, no dialog. */
export function SwitchRow({ icon: Icon, label, hint, checked, onChange }: { icon: LucideIcon; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <li>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-14 w-full items-center gap-3.5 px-4 py-2.5 text-left hover:bg-accent focus-visible:-outline-offset-2">
        <Icon aria-hidden size={20} strokeWidth={1.9} className="shrink-0 text-muted-foreground" />
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="font-medium">{label}</span>
          {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
        </span>
        <span aria-hidden className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-primary" : "bg-input"}`}>
          <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-background shadow transition-transform ${checked ? "translate-x-5" : ""}`} />
        </span>
      </button>
    </li>
  );
}

/** A settings row that opens an external page in a new tab. */
export function ExternalRow({ icon: Icon, label, value, href }: { icon: LucideIcon; label: string; value?: ReactNode; href: string }) {
  return (
    <li>
      <a href={href} target="_blank" rel="noopener noreferrer" className="flex min-h-14 w-full items-center gap-3.5 px-4 py-2.5 text-left hover:bg-accent focus-visible:-outline-offset-2">
        <Icon aria-hidden size={20} strokeWidth={1.9} className="shrink-0 text-muted-foreground" />
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4">
          <span className="font-medium">{label}</span>
          {value && <span className="min-w-0 text-sm wrap-anywhere text-muted-foreground">{value}</span>}
        </span>
        <ExternalLink aria-hidden size={16} className="shrink-0 text-muted-foreground" />
        <span className="sr-only">(atveras jaunā cilnē)</span>
      </a>
    </li>
  );
}
