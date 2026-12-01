// "Priekšmetu krāsas": pick a palette colour per subject. Overrides live on this device (src/lib/subjects.ts).
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { ek } from "../../lib/api";
import { addDays, isoDate, startOfWeek } from "../../lib/format";
import { PALETTE_SIZE, setSubjectColor, subjectIndex, subjectKey, subjectStyle, useSubjectColors } from "../../lib/subjects";
import { Card } from "../../ui/Card";
import { Chevron } from "../../ui/Controls";
import { Loading } from "../../ui/States";
import s from "./Profile.module.css";

/** Accessible names for --s-0 … --s-11, in palette order. */
export const COLOR_NAMES = ["Zila", "Violeta", "Rozā", "Sarkana", "Oranža", "Dzeltena", "Dzeltenzaļa", "Zaļa", "Tirkīza", "Debeszila", "Indigo", "Brūna"];

interface DiaryDay {
  lessons: { classJournalName: string }[] | null;
}
interface Summary {
  evaluations: { disciplineName: string }[] | null;
}

/** Subjects from this week's diary plus recent grades, one entry per colour key, alphabetical. */
function useSubjects() {
  const mon = startOfWeek(new Date());
  const from = isoDate(mon);
  const to = isoDate(addDays(mon, 6));
  const diary = useQuery({
    queryKey: ["profile", "week-diary", from],
    queryFn: () => ek<DiaryDay[] | null>("/diary", { from, to }),
    staleTime: 10 * 60_000,
  });
  const summary = useQuery({
    queryKey: ["profile", "evaluations-summary"],
    queryFn: () => ek<Summary>("/evaluations/summary"),
    staleTime: 10 * 60_000,
  });
  const names = [
    ...(diary.data ?? []).flatMap((d) => (d.lessons ?? []).map((l) => l.classJournalName)),
    ...(summary.data?.evaluations ?? []).map((e) => e.disciplineName),
  ];
  const byKey = new Map<string, string>();
  for (const n of names) {
    const k = n && subjectKey(n);
    if (!k) continue;
    const prev = byKey.get(k);
    // Prefer the shorter spelling ("Matemātika" over "Matemātika I").
    if (!prev || n.length < prev.length) byKey.set(k, n.trim());
  }
  return {
    pending: diary.isPending && summary.isPending,
    failed: diary.isError && summary.isError,
    subjects: [...byKey.values()].sort((a, b) => a.localeCompare(b, "lv")),
  };
}

export function Colors() {
  const overrides = useSubjectColors();
  const { pending, failed, subjects } = useSubjects();
  const [open, setOpen] = useState<string | null>(null);

  return (
    <Card title="Priekšmetu krāsas">
      <p className={s.lead}>Katram priekšmetam ir sava krāsa visās lapās. Pieskaries priekšmetam, lai izvēlētos citu.</p>
      {pending ? (
        <Loading lines={4} />
      ) : failed || !subjects.length ? (
        <p className={s.note}>Neizdevās atrast priekšmetus šīs nedēļas dienasgrāmatā vai jaunākajās atzīmēs.</p>
      ) : (
        <ul className={s.colorList}>
          {subjects.map((name) => (
            <SubjectColor
              key={name}
              name={name}
              changed={subjectKey(name) in overrides}
              open={open === name}
              onToggle={() => setOpen(open === name ? null : name)}
            />
          ))}
        </ul>
      )}
      <p className={s.note}>Krāsas glabājas tikai šajā ierīcē.</p>
    </Card>
  );
}

function SubjectColor({ name, changed, open, onToggle }: { name: string; changed: boolean; open: boolean; onToggle: () => void }) {
  const id = useId();
  const current = subjectIndex(name);
  return (
    <li className={s.colorRow} style={subjectStyle(name)}>
      <button type="button" className={s.colorBtn} aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span className={s.colorDot} aria-hidden />
        <span className={s.colorName}>{name}</span>
        <span className={s.colorMeta}>
          {COLOR_NAMES[current]}
          {changed && ", mainīta"}
        </span>
        <span className={`${s.colorChevron} ${open ? s.colorChevronOpen : ""}`} aria-hidden>
          <Chevron />
        </span>
      </button>
      {open && (
        <div id={id} className={s.palettePanel}>
          <fieldset className={s.palette}>
            <legend className="visually-hidden">Krāsa priekšmetam {name}</legend>
            {Array.from({ length: PALETTE_SIZE }, (_, i) => (
              <label key={i} className={s.swatch} style={{ "--sw": `var(--s-${i})` } as React.CSSProperties} title={COLOR_NAMES[i]}>
                <input
                  type="radio"
                  name={`color-${id}`}
                  checked={current === i}
                  onChange={() => setSubjectColor(name, i)}
                  className="visually-hidden"
                />
                <span className={s.swatchDot} aria-hidden />
                <span className="visually-hidden">{COLOR_NAMES[i]}</span>
              </label>
            ))}
          </fieldset>
          <button type="button" className={s.reset} onClick={() => setSubjectColor(name, null)} disabled={!changed}>
            Atiestatīt
          </button>
        </div>
      )}
    </li>
  );
}
