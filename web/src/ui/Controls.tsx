import { useEffect, useRef, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button as UiButton } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Segmented control for switching views/filters within a page. */
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; /** Tooltip: what the option does. */ title?: string }[]; label: string }) {
  // Tabs pattern: one tab stop, arrow keys (and Home/End) move between options and select them.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = options.findIndex((o) => o.value === value);
    const last = options.length - 1;
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const j = next < 0 ? last : next > last ? 0 : next;
    onChange(options[j].value);
    e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[j]?.focus();
  };
  // Narrow screens scroll the control sideways: keep the selected option in view.
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el && bar.current) bar.current.scrollLeft = Math.max(0, el.offsetLeft - (bar.current.clientWidth - el.offsetWidth) / 2);
  }, [value]);
  return (
    <div ref={bar} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="relative inline-flex max-w-full gap-0.5 overflow-x-auto overscroll-x-contain rounded-lg bg-muted p-[3px] [scrollbar-width:none]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          tabIndex={o.value === value || !options.some((x) => x.value === value) ? 0 : -1}
          title={o.title}
          onClick={() => onChange(o.value)}
          className="h-8 rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground aria-selected:bg-card aria-selected:text-foreground aria-selected:shadow-sm dark:aria-selected:bg-input pointer-coarse:h-10 pointer-coarse:px-4"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const VARIANT = { primary: "default", ghost: "outline", icon: "ghost" } as const;

/** App button on top of shadcn's: primary action, secondary (outlined), or icon-only. */
export function Button({ variant = "ghost", className, ...p }: Omit<ComponentProps<"button">, "ref"> & { variant?: keyof typeof VARIANT }) {
  return <UiButton type="button" {...p} variant={VARIANT[variant]} size={variant === "icon" ? "icon-lg" : "lg"} className={cn(variant === "icon" && "text-muted-foreground", className)} />;
}

/** Highlighter mark — for tests and "today". Use sparingly. */
export function Mark({ children }: { children: ReactNode }) {
  return <mark className="rounded-[3px] bg-urgent px-1 font-semibold text-urgent-foreground">{children}</mark>;
}

/** Small neutral tag, e.g. lesson type abbreviation or room. */
export function Tag({ children }: { children: ReactNode }) {
  return <Badge variant="outline" className="rounded-md text-muted-foreground">{children}</Badge>;
}

export const Chevron = ({ dir = "right" }: { dir?: "left" | "right" }) => (dir === "left" ? <ChevronLeft aria-hidden size={18} /> : <ChevronRight aria-hidden size={18} />);

/** On/off setting with a label (and a hint under it). */
export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-11 w-full items-center justify-between gap-4 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
      <span className="grid gap-0.5">
        <span className="font-medium">{label}</span>
        {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
      </span>
      <span aria-hidden className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-primary" : "bg-input")}>
        <span className={cn("absolute top-0.5 left-0.5 size-5 rounded-full bg-background shadow transition-transform", checked && "translate-x-5")} />
      </span>
    </button>
  );
}
