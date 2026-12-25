import { useEffect, useLayoutEffect, useRef, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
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
  // Fade whichever edge has more options beyond it. A mask, so it works on any theme and surface.
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const fade = () => {
      const left = el.scrollLeft > 1;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      el.style.maskImage = left || right ? `linear-gradient(to right, ${left ? "transparent, #000 2rem" : "#000"}, ${right ? "#000 calc(100% - 2rem), transparent" : "#000"})` : "";
    };
    fade();
    el.addEventListener("scroll", fade, { passive: true });
    // The options too: a count badge arriving widens the content without resizing the bar.
    const ro = new ResizeObserver(fade);
    for (const x of [el, ...el.children]) ro.observe(x);
    return () => {
      el.removeEventListener("scroll", fade);
      ro.disconnect();
    };
  }, [options.length]);
  // The raised pill is one element that slides to the selected option. It jumps into place on first paint and on
  // resize (labels change width with the font), and only glides when the user picks another option.
  const pill = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  useLayoutEffect(() => {
    const place = (animate: boolean) => {
      const el = bar.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      const p = pill.current;
      if (!p) return;
      p.style.opacity = el ? "1" : "0";
      if (!el) return;
      p.style.transitionDuration = animate ? "" : "0s";
      p.style.width = `${el.offsetWidth}px`;
      p.style.transform = `translateX(${el.offsetLeft}px)`;
    };
    place(placed.current);
    placed.current = true;
    const ro = new ResizeObserver(() => place(false));
    if (bar.current) ro.observe(bar.current);
    return () => ro.disconnect();
  }, [value]);
  return (
    <div ref={bar} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="relative inline-flex max-w-full gap-0.5 overflow-x-auto overscroll-x-contain rounded-lg bg-muted p-[3px] [scrollbar-width:none]">
      <span ref={pill} aria-hidden className="pointer-events-none absolute top-[3px] bottom-[3px] left-0 rounded-md bg-card opacity-0 shadow-sm transition-[transform,width] duration-250 ease-[cubic-bezier(0.3,0.9,0.3,1)] motion-reduce:transition-none dark:bg-input" />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          tabIndex={o.value === value || !options.some((x) => x.value === value) ? 0 : -1}
          title={o.title}
          onClick={() => onChange(o.value)}
          className="relative h-8 rounded-md focus-visible:-outline-offset-2 px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground aria-selected:text-foreground pointer-coarse:h-10 pointer-coarse:px-4 pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-[3px]"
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
  // 44px on touch, unless the caller gives the button its own size.
  const sized = /(^|\s)(h|size)-\d/.test(className ?? "");
  const touch = !sized && (variant === "icon" ? "pointer-coarse:size-11" : "pointer-coarse:h-11");
  return <UiButton type="button" {...p} variant={VARIANT[variant]} size={variant === "icon" ? "icon-lg" : "lg"} className={cn(variant === "icon" && "text-muted-foreground", touch, className)} />;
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
