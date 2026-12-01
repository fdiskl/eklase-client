import { subjectStyle, useSubjectColors } from "../../lib/subjects";
import s from "./Mail.module.css";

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
export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  useSubjectColors();
  return (
    <span className={`${s.avatar} ${size === "lg" ? s.avatarLg : ""}`} style={subjectStyle(`person:${name}`)} aria-hidden>
      {initials(name)}
    </span>
  );
}
