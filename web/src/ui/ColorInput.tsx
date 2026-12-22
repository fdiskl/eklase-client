import { useId } from "react";
import { cn } from "@/lib/utils";

/** The system colour picker with a label. `null` = nothing picked here yet, shown as a colour wheel. */
export function ColorInput({ label, value, onChange }: { label: string; value: string | null; onChange: (hex: string) => void }) {
  const id = useId();
  return (
    <span className="flex min-h-11 items-center gap-3 text-sm">
      <span className={cn("relative size-9 shrink-0 overflow-hidden rounded-md border has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring", value && "ring-2 ring-ring ring-offset-2 ring-offset-card")} style={{ background: value ?? "conic-gradient(#ef4444, #eab308, #22c55e, #06b6d4, #6366f1, #ec4899, #ef4444)" }}>
        <input id={id} type="color" value={value ?? "#808080"} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
      </span>
      <label htmlFor={id} className="cursor-pointer">{label}</label>
    </span>
  );
}
