import { CalendarPlus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { googleEvent, outlookEvent, saveIcs } from "../../lib/calendar";
import type { CalEvent } from "../../lib/ics";
import { inTelegram } from "../../lib/telegram";
import { Button } from "../../ui/Controls";

export const LINK =
  "inline-flex h-10 items-center justify-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-medium shadow-xs hover:bg-accent pointer-coarse:h-11";
export const ExtLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className={LINK}>
    {children}
  </a>
);

/** Hours before. */
const REMIND = [
  { value: 0, label: "Bez atgādinājuma" },
  { value: 1, label: "1 stundu pirms" },
  { value: 24, label: "1 dienu pirms" },
  { value: 48, label: "2 dienas pirms" },
  { value: 72, label: "3 dienas pirms" },
  { value: 168, label: "Nedēļu pirms" },
];

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * "Pievienot kalendāram" for one test or homework: the day, time and reminder can be changed first, then pick a calendar.
 * `suggested` is what it starts from; `file` names the .ics.
 */
export function AddEvent({ suggested, file }: { suggested: CalEvent; file: string }) {
  const [e, setE] = useState<CalEvent | null>(null);
  if (!e)
    return (
      <Button className="justify-self-start pointer-coarse:h-11" onClick={() => setE(suggested)}>
        <CalendarPlus aria-hidden /> Pievienot kalendāram
      </Button>
    );

  const set = (patch: Partial<CalEvent>) => setE({ ...e, ...patch });
  const times = e.times;
  const setStart = (v: string) => {
    if (!times || !v) return;
    // The end moves along, so the length stays.
    const length = Math.max(5, toMin(times[1]) - toMin(times[0]));
    set({ times: [v, toTime(Math.min(toMin(v) + length, 23 * 60 + 59))] });
  };
  const wrong = !!times && times[0] >= times[1];
  const field = "pointer-coarse:h-11";
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Datums" className="col-span-2">
          <Input type="date" required value={e.date} onChange={(x) => x.target.value && set({ date: x.target.value })} className={field} />
        </Field>
        {times && (
          <>
            <Field label="No">
              <Input type="time" required value={times[0]} onChange={(x) => setStart(x.target.value)} className={field} />
            </Field>
            <Field label="Līdz">
              <Input type="time" required value={times[1]} aria-invalid={wrong} onChange={(x) => x.target.value && set({ times: [times[0], x.target.value] })} className={field} />
            </Field>
          </>
        )}
      </div>
      {wrong && <p role="alert" className="-mt-2 text-sm text-destructive">Beigām jābūt pēc sākuma.</p>}
      <label className="flex min-h-8 items-center gap-3 pointer-coarse:min-h-11">
        <Checkbox
          className="size-5.5 border-muted-foreground"
          checked={!times}
          onCheckedChange={(v) => set(v === true ? { times: null, remind: e.remind === 1 ? 24 : e.remind } : { times: suggested.times ?? ["08:30", "09:10"] })}
        />
        Visa diena
      </label>
      {!inTelegram() && (
        <Field label="Atgādinājums">
          <select value={e.remind ?? 0} onChange={(x) => set({ remind: Number(x.target.value) })} className="h-9 w-full rounded-md border border-input bg-card px-2 text-sm pointer-coarse:h-11">
            {REMIND.filter((r) => times || r.value !== 1).map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
                {!times && r.value > 0 && ", 18:00"}
              </option>
            ))}
          </select>
        </Field>
      )}
      <div className="flex flex-wrap gap-2">
        {wrong ? null : (
          <>
            <ExtLink href={googleEvent(e)}>Google</ExtLink>
            <ExtLink href={outlookEvent(e)}>Outlook</ExtLink>
            {!inTelegram() && (
              <button type="button" className={LINK} onClick={() => saveIcs([e], file)}>
                Apple vai cits (.ics)
              </button>
            )}
          </>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {inTelegram() ? "Atgādinājumu iestati lapā, kas atvērsies." : "Google un Outlook atgādinājumu no šejienes nepieņem: iestati to lapā, kas atvērsies."}
      </p>
    </div>
  );
}

function Field({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={className}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}
