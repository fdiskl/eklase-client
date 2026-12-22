// "Dalīties ar nedēļu": the week's timetable drawn as a picture, to send, save or print. Only subjects, rooms, times and
// test marks: no grades or homework, since it's made to be shown to others.
import { Download, Printer, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { saveBlob } from "../../lib/api";
import { dayMonth, isoDate, parseDate, weekday } from "../../lib/format";
import { useBells, type BellSchedule } from "../../lib/local";
import { subjectChoice } from "../../lib/subjects";
import { inTelegram } from "../../lib/telegram";
import { Button, Switch } from "../../ui/Controls";
import { Modal } from "../../ui/Modal";
import { Loading } from "../../ui/States";
import { cap, isTestLesson, realLessons, roomLabel, scheduledTestFor } from "./data";
import type { DiaryDay, Lesson, TestScheduleDay } from "./types";

const W = 1600;
const PAD = 40;
const HEAD = 110;
const DAYS = 62;
const NUM = 110;
const ROW = 104;
const INK = "#16213a";
const SOFT = "#5b6478";
const LINE = "#d9dee8";

/** Break `text` into at most `max` lines of `width`; the last one ends with "…" if there's more. */
function wrap(c: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const word of text.split(/\s+/)) {
    const next = cur ? `${cur} ${word}` : word;
    if (!cur || c.measureText(next).width <= width) cur = next;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  lines.push(cur);
  const shown = lines.slice(0, max);
  return shown.map((l, i) => {
    const more = i === max - 1 && lines.length > max;
    if (!more && c.measureText(l).width <= width) return l;
    let s = l;
    while (s && c.measureText(`${s}…`).width > width) s = s.slice(0, -1);
    return `${s.trimEnd()}…`;
  });
}

async function draw(days: DiaryDay[], bells: BellSchedule, schedule: TestScheduleDay[] | undefined, tests: boolean): Promise<Blob | null> {
  const css = getComputedStyle(document.documentElement);
  const family = getComputedStyle(document.body).fontFamily;
  await Promise.all([400, 600, 700].map((w) => document.fonts.load(`${w} 22px ${family}`, "Āčģķ").catch(() => [])));
  const cols = days.filter((d, i) => i < 5 || realLessons(d).length);
  const numbers = cols.flatMap((d) => realLessons(d).flatMap((l) => l.lessonNumber ?? []));
  const first = Math.min(...numbers, 1);
  const rows = Math.max(...numbers) - first + 1;
  const H = PAD * 2 + HEAD + DAYS + rows * ROW;
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const c = canvas.getContext("2d");
  if (!c) return null;
  const font = (size: number, weight = 400) => (c.font = `${weight} ${size}px ${family}`);
  const colW = (W - PAD * 2 - NUM) / cols.length;

  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  c.textBaseline = "alphabetic";
  c.fillStyle = INK;
  font(44, 700);
  c.fillText("Stundu saraksts", PAD, PAD + 44);
  font(26);
  c.fillStyle = SOFT;
  c.fillText(`${dayMonth(cols[0].date)} – ${dayMonth(cols[cols.length - 1].date)}`, PAD, PAD + 84);

  const top = PAD + HEAD;
  cols.forEach((d, i) => {
    const x = PAD + NUM + i * colW;
    font(24, 600);
    c.fillStyle = INK;
    c.fillText(`${cap(weekday(d.date))}, ${parseDate(d.date).getDate()}.`, x + 14, top + 38);
  });
  for (let r = 0; r <= rows; r++) {
    c.fillStyle = r ? LINE : INK;
    c.fillRect(PAD, top + DAYS + r * ROW - 1, W - PAD * 2, r ? 1 : 2);
  }
  for (let r = 0; r < rows; r++) {
    const n = first + r;
    const y = top + DAYS + r * ROW;
    c.fillStyle = INK;
    font(26, 700);
    c.fillText(`${n}.`, PAD, y + 40);
    if (bells[n]) {
      font(18);
      c.fillStyle = SOFT;
      c.fillText(bells[n][0], PAD, y + 66);
      c.fillText(bells[n][1], PAD, y + 88);
    }
    cols.forEach((d, i) => {
      // Two groups in one period share the cell.
      const here = realLessons(d).filter((l) => l.lessonNumber === n);
      const w = (colW - 8) / (here.length || 1);
      here.forEach((l, k) => cell(l, d, PAD + NUM + i * colW + 4 + k * w, y + 5, w - 4, ROW - 10));
    });
  }

  function cell(l: Lesson, d: DiaryDay, x: number, y: number, w: number, h: number) {
    const choice = subjectChoice(l.classJournalName);
    const color = (typeof choice === "string" ? choice : css.getPropertyValue(`--s-${choice}`).trim()) || SOFT;
    c!.fillStyle = color;
    c!.globalAlpha = 0.14;
    c!.beginPath();
    c!.roundRect(x, y, w, h, 10);
    c!.fill();
    c!.globalAlpha = 1;
    c!.beginPath();
    c!.roundRect(x, y, 6, h, 3);
    c!.fill();
    c!.fillStyle = INK;
    font(21, 600);
    const lines = wrap(c!, l.classJournalName, w - 28, 2);
    lines.forEach((t, i) => c!.fillText(t, x + 16, y + 28 + i * 25));
    const test = tests && isTestLesson(l, scheduledTestFor(schedule, d.date, l));
    font(18, test ? 700 : 400);
    c!.fillStyle = test ? INK : SOFT;
    const note = [test && "Pārbaudes darbs", roomLabel(l)].filter(Boolean).join(", ");
    if (note) c!.fillText(wrap(c!, note, w - 28, 1)[0], x + 16, y + h - 12);
  }

  return new Promise((ok) => canvas.toBlob(ok, "image/png"));
}

export function WeekShare({ open, onClose, days, schedule }: { open: boolean; onClose: () => void; days?: DiaryDay[]; schedule?: TestScheduleDay[] }) {
  return (
    <Modal open={open} onClose={onClose} size="lg" title="Nedēļas stundu saraksts" description="Attēlā ir tikai stundas, laiki un kabineti, bez atzīmēm un mājasdarbiem.">
      {days ? <Body days={days} schedule={schedule} /> : <Loading lines={6} />}
    </Modal>
  );
}

function Body({ days, schedule }: { days: DiaryDay[]; schedule?: TestScheduleDay[] }) {
  const bells = useBells();
  const [tests, setTests] = useState(true);
  const [pic, setPic] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let url = "";
    let gone = false;
    draw(days, bells, schedule, tests)
      .catch(() => null)
      .then((blob) => {
        if (gone) return;
        if (!blob) return setFailed(true);
        url = URL.createObjectURL(blob);
        setPic({ blob, url });
      });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [days, bells, schedule, tests]);

  if (failed) return <p>Attēlu neizdevās izveidot.</p>;
  const name = `stundas-${isoDate(parseDate(days[0].date))}.png`;
  const file = pic && new File([pic.blob], name, { type: "image/png" });
  const canShare = !!file && !!navigator.canShare?.({ files: [file] });
  const share = () =>
    navigator.share({ files: [file!] }).catch((e: unknown) => {
      // Closing the share sheet is not an error.
      if (!(e instanceof DOMException && e.name === "AbortError")) toast.error("Neizdevās dalīties. Lejupielādē attēlu.");
    });
  // Telegram's webviews can neither save a generated file nor print.
  const plain = !inTelegram();
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap gap-2">
        {canShare && (
          <Button variant="primary" className="pointer-coarse:h-11" onClick={share}>
            <Share2 aria-hidden /> Dalīties
          </Button>
        )}
        {plain && (
          <>
            <Button className="pointer-coarse:h-11" disabled={!pic} onClick={() => pic && saveBlob(pic.blob, name)}>
              <Download aria-hidden /> Lejupielādēt
            </Button>
            <Button className="pointer-coarse:h-11" disabled={!pic} onClick={() => window.print()}>
              <Printer aria-hidden /> Drukāt
            </Button>
          </>
        )}
        {!plain && !canShare && <p className="text-sm text-muted-foreground">Lai saglabātu, turi pirkstu uz attēla vai atver lapu pārlūkā.</p>}
      </div>
      <Switch checked={tests} onChange={setTests} label="Atzīmēt pārbaudes darbus" />
      {pic ? <img src={pic.url} alt="Nedēļas stundu saraksts" className="w-full rounded-lg ring-1 ring-border" /> : <Loading lines={6} />}
      {/* What gets printed instead of the page (see base.css). */}
      {pic && createPortal(<img src={pic.url} alt="" className="print-only" />, document.body)}
    </div>
  );
}
