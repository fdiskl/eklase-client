import type { ComponentProps, KeyboardEvent, ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button as UiButton } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Segmented control for switching views/filters within a page. */
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string }) {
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
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-muted p-[3px] [scrollbar-width:none]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          tabIndex={o.value === value || !options.some((x) => x.value === value) ? 0 : -1}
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
