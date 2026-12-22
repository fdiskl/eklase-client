// The focus timer ("Mācību taimeris"): one per device, kept in localStorage so it runs on while the user is on another
// page or reloads. The block starts it; FocusWatcher (mounted by the shell) says when time is up.
import { isoDate } from "../../lib/format";
import { store } from "../../lib/store";

export type Phase = "work" | "break";

export interface FocusState {
  phase: Phase;
  /** Length of the running (or paused) phase in minutes. */
  length: number;
  /** When it ends (ms); null when paused or not started. */
  end: number | null;
  /** Milliseconds left when paused; null = not started. */
  left: number | null;
  /** Minutes worked on `day`. */
  day: string;
  minutes: number;
}

const timer = store<FocusState>("ek.focus", { phase: "work", length: 0, end: null, left: null, day: "", minutes: 0 });
export const useFocus = timer.use;
export const minutesToday = (s: FocusState) => (s.day === isoDate(new Date()) ? s.minutes : 0);

let audio: AudioContext | null = null;
/** Browsers only allow sound from a page after a tap, so the sound is prepared when the timer is started. */
function prepareSound() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    /* no sound here */
  }
}

/** Two short soft notes. */
export function chime() {
  if (audio?.state !== "running") return;
  [660, 880].forEach((f, i) => {
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    const at = audio!.currentTime + i * 0.25;
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.2, at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    osc.connect(gain).connect(audio!.destination);
    osc.start(at);
    osc.stop(at + 0.55);
  });
}

export function start(phase: Phase, minutes: number) {
  prepareSound();
  timer.set({ ...timer.get(), phase, length: minutes, end: Date.now() + minutes * 60_000, left: null });
}
export function pause() {
  const s = timer.get();
  if (s.end != null) timer.set({ ...s, end: null, left: Math.max(0, s.end - Date.now()) });
}
export function resume() {
  prepareSound();
  const s = timer.get();
  if (s.left != null) timer.set({ ...s, end: Date.now() + s.left, left: null });
}
export const stop = () => timer.set({ ...timer.get(), phase: "work", end: null, left: null });

/** Time is up: count the work done and line up the other phase. Returns the phase that ended, or null if none did. */
export function finish(now = Date.now()): Phase | null {
  const s = timer.get();
  if (s.end == null || s.end > now) return null;
  const worked = s.phase === "work" ? s.length : 0;
  timer.set({ ...s, phase: s.phase === "work" ? "break" : "work", end: null, left: null, day: isoDate(new Date()), minutes: minutesToday(s) + worked });
  return s.phase;
}
