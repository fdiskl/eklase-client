import { time } from "../../lib/format";
import { cn } from "@/lib/utils";
import { Rich } from "../../ui/Rich";
import type { DiaryDay } from "./types";

export const extrasCount = (d: DiaryDay) => (d.diaryNotes?.length ?? 0) + (d.behaviourEntries?.length ?? 0);

/** The class teacher's notes and behaviour entries for a day. */
export function DayExtras({ day }: { day: DiaryDay }) {
  if (!extrasCount(day)) return null;
  return (
    <ul className="grid gap-5">
      {(day.diaryNotes ?? []).map((n, i) => (
        <li key={`n${i}`}>
          <p className="font-semibold">Klases audzinātājas piezīme</p>
          <Rich html={n.text} />
          <p className="text-sm text-muted-foreground">
            {n.teacherName}, {time(n.timeCreated)}
          </p>
        </li>
      ))}
      {(day.behaviourEntries ?? []).map((b, i) => (
        <li key={`b${i}`}>
          <p className={cn("font-semibold", b.type === "negative" ? "text-destructive" : "text-grade-top")}>
            {b.type === "negative" ? "Aizrādījums" : "Uzslava"}
            {b.disciplineName && <span className="font-normal text-muted-foreground"> ({b.disciplineName})</span>}
          </p>
          <Rich html={b.recordText} />
          <p className="text-sm text-muted-foreground">{b.authorName}</p>
        </li>
      ))}
    </ul>
  );
}
