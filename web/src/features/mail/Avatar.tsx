import { cn } from "@/lib/utils";
import { subjectStyle, useSubjectColors } from "../../lib/subjects";

/** "Kozinda Maksims" -> "KM"; "E-klase" -> "E". */
export function initials(name: string): string {
  const words = name
    .replace(/\(.*?\)/g, "")
    .split(/[\s,]+/)
    .filter((w) => /\p{L}/u.test(w));
  if (!words.length) return "?";
  const first = (w: string) => w.match(/\p{L}/u)?.[0] ?? "";
  return (words.length === 1 ? first(words[0]) : first(words[0]) + first(words[1])).toLocaleUpperCase("lv-LV");
}

/** Initials circle. Its colour comes from the subject palette, hashed from the name, so a person keeps one colour. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  useSubjectColors();
  return (
    <span
      aria-hidden
      style={subjectStyle(`person:${name}`)}
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--subj)_16%,var(--sheet))] text-sm font-semibold text-[color-mix(in_srgb,var(--subj)_55%,var(--ink))] select-none",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
