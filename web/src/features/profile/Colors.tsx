// "Priekšmetu krāsas": pick a palette colour per subject. Overrides live on this device (src/lib/subjects.ts).
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Palette } from "lucide-react";
import { useId, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ek } from "../../lib/api";
import { addDays, isoDate, startOfWeek } from "../../lib/format";
import { PALETTE_SIZE, setSubjectColor, subjectIndex, subjectKey, useSubjectColors } from "../../lib/subjects";
import { SubjectDot } from "../../ui/Card";
import { Modal } from "../../ui/Modal";
import { Empty, Loading } from "../../ui/States";
import { SettingRow } from "./Settings";

/** Accessible names for --s-0 … --s-11, in palette order. */
const COLOR_NAMES = ["Zila", "Violeta", "Rozā", "Sarkana", "Oranža", "Dzeltena", "Dzeltenzaļa", "Zaļa", "Tirkīza", "Debeszila", "Indigo", "Brūna"];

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
    subjects: [...byKey.values()].sort((a, b) => a.localeCompare(b, "lv")),
  };
}

const PREVIEW = 6;

export function ColorsSetting({ open, onOpen, onClose }: { open: boolean; onOpen: () => void; onClose: () => void }) {
  const overrides = useSubjectColors();
  const { pending, subjects } = useSubjects();
  const [picking, setPicking] = useState<string | null>(null);

  return (
    <>
      <SettingRow
        icon={Palette}
        label="Priekšmetu krāsas"
        value={
          <span className="flex gap-1" aria-hidden>
            {subjects.slice(0, PREVIEW).map((name) => (
              <SubjectDot key={name} name={name} size={12} />
            ))}
          </span>
        }
        onClick={onOpen}
      />
      <Modal open={open} onClose={onClose} title="Priekšmetu krāsas" description="Katram priekšmetam ir sava krāsa visās lapās. Krāsas glabājas tikai šajā ierīcē.">
        {pending ? (
          <Loading lines={6} />
        ) : !subjects.length ? (
          <Empty title="Priekšmeti nav atrasti." hint="Tos meklē šīs nedēļas dienasgrāmatā un jaunākajās atzīmēs." />
        ) : (
          <ul className="-mx-2 -my-3">
            {subjects.map((name) => (
              <SubjectColor key={name} name={name} changed={subjectKey(name) in overrides} open={picking === name} onToggle={() => setPicking(picking === name ? null : name)} />
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}

function SubjectColor({ name, changed, open, onToggle }: { name: string; changed: boolean; open: boolean; onToggle: () => void }) {
  const id = useId();
  const current = subjectIndex(name);
  return (
    <li className="border-b last:border-b-0">
      <button type="button" className="flex min-h-12 w-full items-center gap-3 rounded-md px-2 text-left hover:bg-accent" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <SubjectDot name={name} size={14} />
        <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
        <span className="text-sm whitespace-nowrap text-muted-foreground">
          {COLOR_NAMES[current]}
          {changed && ", mainīta"}
        </span>
        <ChevronDown aria-hidden size={18} className={cn("shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div id={id} className="px-2 pb-3">
          <fieldset className="grid grid-cols-6 justify-items-center sm:grid-cols-12">
            <legend className="sr-only">Krāsa priekšmetam {name}</legend>
            {Array.from({ length: PALETTE_SIZE }, (_, i) => (
              <label key={i} className="grid size-11 cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-ring" style={{ "--sw": `var(--s-${i})` } as CSSProperties} title={COLOR_NAMES[i]}>
                <input type="radio" name={`color-${id}`} checked={current === i} onChange={() => setSubjectColor(name, i)} className="peer sr-only" />
                <span className="size-7 rounded-full bg-(--sw) peer-checked:ring-2 peer-checked:ring-(--sw) peer-checked:ring-offset-2 peer-checked:ring-offset-card" aria-hidden />
                <span className="sr-only">{COLOR_NAMES[i]}</span>
              </label>
            ))}
          </fieldset>
          {changed && (
            <Button variant="ghost" size="sm" className="mt-1 pointer-coarse:h-11" onClick={() => setSubjectColor(name, null)}>
              Atiestatīt
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
