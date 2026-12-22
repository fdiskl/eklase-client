import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { Button } from "../../../ui/Controls";
import { useNow } from "../../diary/plan";
import { minutesToday, pause, resume, start, stop, useFocus } from "../focusTimer";
import type { BlockDef, BlockProps } from "../layout/types";
import { Module } from "../Module";

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function Focus({ opt }: BlockProps) {
  const s = useFocus();
  const running = s.end != null;
  const paused = s.left != null;
  // Ticks only while it runs.
  useNow(running ? 500 : 3_600_000);
  const length = s.phase === "work" ? opt<number>("work") : opt<number>("break");
  const left = running ? s.end! - Date.now() : (s.left ?? length * 60_000);
  const total = (running || paused ? s.length : length) * 60_000;
  const done = minutesToday(s);
  return (
    <Module title="Mācību taimeris" count={done ? `šodien ${done} min` : undefined}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 py-3">
        <div className="min-w-28">
          <p className="text-3xl leading-tight font-semibold tracking-tight tabular-nums" role="timer">
            {mmss(left)}
          </p>
          <p className="text-sm text-muted-foreground">{s.phase === "work" ? "Mācības" : "Pauze"}{paused && ", apturēts"}</p>
        </div>
        <div className="flex items-center gap-2">
          {running ? (
            <Button className="pointer-coarse:h-11" onClick={pause}>
              <Pause aria-hidden /> Apturēt
            </Button>
          ) : (
            <Button variant="primary" className="pointer-coarse:h-11" onClick={() => (paused ? resume() : start(s.phase, length))}>
              <Play aria-hidden /> {paused ? "Turpināt" : s.phase === "work" ? "Sākt" : "Sākt pauzi"}
            </Button>
          )}
          {(running || paused || s.phase === "break") && (
            <Button variant="icon" className="pointer-coarse:size-11" aria-label="Sākt no jauna" title="Sākt no jauna" onClick={stop}>
              <RotateCcw aria-hidden />
            </Button>
          )}
        </div>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, 100 - (left / total) * 100))}%` }} />
      </div>
    </Module>
  );
}

export const FOCUS_BLOCK: BlockDef = {
  type: "focus",
  name: "Mācību taimeris",
  description: "Mācies noteiktu laiku, tad paņem pauzi. Skaita, cik minūšu šodien sanācis.",
  icon: Timer,
  span: 1,
  variants: [{ id: "timer", name: "Taimeris" }],
  options: [
    { key: "work", label: "Mācības, minūtes", kind: "number", default: 25, min: 5, max: 120, step: 5 },
    { key: "break", label: "Pauze, minūtes", kind: "number", default: 5, min: 1, max: 60, step: 1, hint: "Kad laiks beidzas, lietotne paziņo, ja tā ir atvērta." },
  ],
  Component: Focus,
};
