import { cn } from "@/lib/utils";
import { lastChar } from "../lib/me";

/** Pick one emoji: a few suggestions, or any other typed into the field. "" = none. */
export function EmojiField({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: string[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1">
      {options.map((e) => (
        <button key={e} type="button" aria-pressed={value === e} onClick={() => onChange(value === e ? "" : e)} className={cn("grid size-11 place-items-center rounded-lg text-xl hover:bg-accent", value === e && "bg-primary/10 ring-2 ring-ring ring-inset")}>
          {e}
        </button>
      ))}
      <input
        value={options.includes(value) ? "" : value}
        onChange={(e) => onChange(lastChar(e.target.value))}
        aria-label={`${label}: cita`}
        placeholder="cita"
        autoComplete="off"
        className="h-11 w-16 rounded-lg bg-card text-center text-base ring-1 ring-input outline-none placeholder:text-sm placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
      />
    </div>
  );
}
