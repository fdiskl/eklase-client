// "Zvanu laiki": automatic (E-klase's times, else the common schedule) unless the user sets their own on this device.
import { BellRing } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { lessonNow, setBells, useBellSource, type BellSchedule, type BellSource } from "../../lib/local";
import { said } from "../../lib/children";
import { Modal } from "../../ui/Modal";
import { SettingRow } from "./Settings";

const LESSONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
type Draft = Record<number, [string, string]>;

/** What's wrong with each row; nothing is saved while any row has a problem. */
function problems(d: Draft): Record<number, string> {
  const out: Record<number, string> = {};
  let prev: { n: number; end: string } | null = null;
  for (const n of LESSONS) {
    const [start, end] = d[n] ?? ["", ""];
    if (!start && !end) continue;
    if (!start || !end) out[n] = "Ievadi abus laikus.";
    else if (start >= end) out[n] = "Beigām jābūt pēc sākuma.";
    else if (prev && start < prev.end) out[n] = `Sākas pirms ${prev.n}. stundas beigām (${prev.end}).`;
    if (end && (!prev || end > prev.end)) prev = { n, end };
  }
  return out;
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Move the end of lesson `n` and every later lesson by `delta` minutes; null if one would leave the day. */
function shifted(d: Draft, n: number, delta: number): Draft | null {
  const out: Draft = { ...d };
  for (const k of LESSONS.filter((k) => k >= n && d[k])) {
    const times = d[k].map((t, i) => (t && !(k === n && i === 0) ? toMin(t) + delta : t));
    if (times.some((t) => typeof t === "number" && (t < 0 || t >= 24 * 60))) return null;
    out[k] = times.map((t) => (typeof t === "number" ? toTime(t) : t)) as [string, string];
  }
  return out;
}

function nowLine(b: BellSchedule): string | null {
  const st = lessonNow(b);
  if (!st) return null;
  if (st.current) return `Tagad notiek ${st.current}. stunda, vēl ${st.minutesLeft} min.`;
  if (st.next) return `Nākamā ir ${st.next}. stunda${st.minutesLeft !== null && st.minutesLeft < 180 ? ` pēc ${st.minutesLeft} min` : ""}.`;
  return "Šodienas stundas ir beigušās.";
}

const SOURCE: Record<BellSource, string> = { eklase: "No E-klases", default: "Parastais grafiks", custom: "Pašu iestatīti" };

export function BellsSetting({ open, onOpen, onClose }: { open: boolean; onOpen: () => void; onClose: () => void }) {
  const { bells: inUse, source, auto } = useBellSource();
  const times = Object.values(inUse);
  return (
    <>
      <SettingRow icon={BellRing} label="Zvanu laiki" value={times.length ? `${SOURCE[source]}, ${times[0][0]}–${times[times.length - 1][1]}` : "Nav iestatīti"} onClick={onOpen} />
      {open && <BellsModal inUse={inUse} source={source} auto={auto} onClose={onClose} />}
    </>
  );
}

function BellsModal({ inUse, source, auto, onClose }: { inUse: BellSchedule; source: BellSource; auto: BellSchedule; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>(inUse);
  /** Schedule before "Atjaunot automātiskos", so it can be undone. */
  const [undo, setUndo] = useState<Draft | null>(null);
  /** Start time of the row being edited, as it was before the edit. */
  const [before, setBefore] = useState<{ n: number; start: string } | null>(null);

  const bad = problems(draft);
  const invalid = Object.keys(bad).length > 0;
  const custom = source === "custom";

  /** Any edit makes the schedule the user's own; clearing every row goes back to automatic. */
  const update = (next: Draft) => {
    setDraft(next);
    if (!Object.keys(problems(next)).length) setBells(next);
  };
  const change = (n: number, i: 0 | 1, v: string) => {
    const row: [string, string] = [...(draft[n] ?? ["", ""])];
    row[i] = v;
    const next = { ...draft, [n]: row };
    if (!row[0] && !row[1]) delete next[n];
    setUndo(null);
    update(next);
  };
  const reset = () => {
    setUndo(draft);
    setBefore(null);
    setDraft(auto);
    setBells({});
  };

  // After a start time moves, offer to move that lesson's end and all later lessons with it.
  const start = before && draft[before.n]?.[0];
  const delta = before?.start && start ? toMin(start) - toMin(before.start) : 0;
  const candidate = before && delta ? shifted(draft, before.n, delta) : null;
  const moved = candidate && !Object.keys(problems(candidate)).length ? candidate : null;

  return (
    <Modal
      open
      onClose={onClose}
      title="Zvanu laiki"
      description={
        source === "eklase"
          ? "Laiki ņemti no E-klases. Ja tie nesakrīt ar skolas zvaniem, izlabo tos šeit."
          : source === "default"
            ? "Skola E-klasē zvanu laikus nav ierakstījusi, tāpēc lieto parasto grafiku: stunda 40 minūtes, starpbrīdis 10 minūtes. Ja zvani ir citādi, izlabo tos šeit."
            : said("Šie ir tavi zvanu laiki.", "Šos zvanu laikus šim bērnam ievadīji tu.") + " Tie glabājas šajā ierīcē."
      }
      size="sm"
      footer={
        <>
          <p className={cn("mr-auto flex-1 basis-40 text-sm", invalid ? "text-destructive" : "text-muted-foreground")} role="status">
            {invalid ? "Nav saglabāts. Izlabo atzīmētās stundas." : `${custom ? "Saglabāts šajā ierīcē." : "Automātiski."} ${nowLine(inUse) ?? ""}`}
          </p>
          <Button size="lg" onClick={onClose}>
            Gatavs
          </Button>
        </>
      }
    >
      {(custom || undo) && (
        <div className="flex flex-wrap gap-2">
          {custom && (
            <Button variant="outline" className="pointer-coarse:h-11" onClick={reset}>
              Atjaunot automātiskos
            </Button>
          )}
          {undo && (
            <Button
              variant="ghost"
              className="pointer-coarse:h-11"
              onClick={() => {
                update(undo);
                setUndo(null);
              }}
            >
              Atsaukt
            </Button>
          )}
        </div>
      )}

      <table className="mt-3 w-full table-fixed border-collapse">
        <caption className="sr-only">Stundu sākuma un beigu laiki</caption>
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th scope="col" className="w-10 pb-1 font-medium">
              Nr.
            </th>
            <th scope="col" className="pb-1 font-medium">
              Sākas
            </th>
            <th scope="col" className="pb-1 pl-2 font-medium">
              Beidzas
            </th>
          </tr>
        </thead>
        {LESSONS.map((n) => {
          const row = draft[n] ?? ["", ""];
          const msgId = `bell-msg-${n}`;
          const field = (i: 0 | 1) => (
            <Input
              type="time"
              className="h-11 px-2.5 tabular-nums md:text-base max-[359px]:[&::-webkit-calendar-picker-indicator]:hidden"
              value={row[i]}
              onChange={(e) => change(n, i, e.target.value)}
              onFocus={i === 0 ? () => before?.n !== n && setBefore({ n, start: row[0] }) : undefined}
              aria-label={`${n}. stunda ${i ? "beidzas" : "sākas"}`}
              aria-invalid={!!bad[n] || undefined}
              aria-describedby={bad[n] ? msgId : undefined}
            />
          );
          return (
            <tbody key={n}>
              <tr>
                <th scope="row" className="py-1 text-left font-semibold tabular-nums">
                  {n}.
                </th>
                <td className="py-1">{field(0)}</td>
                <td className="py-1 pl-2">{field(1)}</td>
              </tr>
              {(bad[n] || (moved && before?.n === n)) && (
                <tr>
                  <td />
                  <td colSpan={2} className="pb-2">
                    {bad[n] && (
                      <p id={msgId} className="text-sm text-destructive">
                        {bad[n]}
                      </p>
                    )}
                    {moved && before?.n === n && (
                      <Button
                        variant="secondary"
                        className="mt-1 h-auto min-h-9 w-full whitespace-normal pointer-coarse:min-h-11"
                        onClick={() => {
                          setBefore(null);
                          update(moved);
                        }}
                      >
                        {shiftLabel(delta, LESSONS.some((k) => k > n && draft[k]))}
                      </Button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          );
        })}
      </table>
    </Modal>
  );
}

const shiftLabel = (delta: number, later: boolean) =>
  `Pārbīdīt ${later ? "arī nākamās stundas" : "arī stundas beigas"} par ${Math.abs(delta)} min ${delta > 0 ? "vēlāk" : "agrāk"}`;
