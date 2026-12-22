import { Hourglass } from "lucide-react";
import { addDays, dayMonth, isoDate, parseDate, plural, relativeDay } from "../../../lib/format";
import { holidaysAhead } from "../../../lib/holidays";
import { useUser } from "../../../lib/queries";
import { daysFrom } from "../../diary/plan";
import { useToday } from "../layout/context";
import type { BlockDef, BlockProps } from "../layout/types";
import { LIST, Module } from "../Module";
import { Nothing } from "./shared";

/** "18.06.2027." or "2027-06-18" → YYYY-MM-DD; null when it isn't a real date. */
export function parseDay(text: string): string | null {
  const lv = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})\.?$/.exec(text.trim());
  const iso = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text.trim());
  const [y, m, d] = lv ? [lv[3], lv[2], lv[1]] : iso ? iso.slice(1) : [];
  if (!y) return null;
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  return date.getMonth() === Number(m) - 1 && date.getDate() === Number(d) ? isoDate(date) : null;
}

const at = (day: string) => parseDate(`${day}T00:00:00`);
const daysLeft = (n: number) => plural(n, "diena", "dienas");

function Countdown({ block, opt, editing }: BlockProps) {
  const { now } = useToday();
  const level = useUser().data?.class.level;
  const ownDate = opt<string>("date").trim();
  if (ownDate) {
    const day = parseDay(ownDate);
    if (!day) return <Nothing editing={editing} title="Atpakaļskaitīšana" text="Datumu ieraksti šādi: 18.06.2027." />;
    const n = daysFrom(at(day), now);
    return n < 0 ? <Nothing editing={editing} title="Atpakaļskaitīšana" text="Šis datums jau ir pagājis." /> : <Big title={opt<string>("what").trim() || "Līdz notikumam"} big={n ? daysLeft(n) : "Šodien"} small={dayMonth(at(day))} />;
  }
  const ahead = holidaysAhead(now, level);
  const first = ahead[0];
  if (!first) return <Nothing editing={editing} title="Līdz brīvdienām" text="Nākamo brīvdienu datumi vēl nav zināmi." />;
  const until = daysFrom(at(first.from), now);
  if (block.variant === "list")
    return (
      <Module title="Brīvdienas">
        <ul className={LIST}>
          {ahead.slice(0, 4).map((h) => {
            const n = daysFrom(at(h.from), now);
            return (
              <li key={h.from} className="flex min-h-14 items-center justify-between gap-4 py-2.5">
                <span>
                  <span className="block font-medium">{h.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {dayMonth(at(h.from))} – {dayMonth(at(h.to))}
                  </span>
                </span>
                <span className="text-right text-sm text-muted-foreground tabular-nums">{n <= 0 ? "tagad" : n === 1 ? "rīt" : `pēc ${plural(n, "dienas", "dienām")}`}</span>
              </li>
            );
          })}
        </ul>
      </Module>
    );
  if (until > 0) return <Big title={`Līdz: ${first.name.toLocaleLowerCase("lv")}`} big={daysLeft(until)} small={`${dayMonth(at(first.from))} – ${dayMonth(at(first.to))}`} />;
  // On holiday: how much of it is left, today included.
  let back = addDays(at(first.to), 1);
  while (back.getDay() === 0 || back.getDay() === 6) back = addDays(back, 1);
  return <Big title={first.name} big={`Vēl ${daysLeft(daysFrom(back, now))}`} small={`Skola sākas ${relativeDay(back, now)}`} />;
}

const Big = ({ title, big, small }: { title: string; big: string; small: string }) => (
  <Module title={title}>
    <div className="py-3">
      <p className="text-3xl leading-tight font-semibold tracking-tight tabular-nums">{big}</p>
      <p className="text-muted-foreground">{small}</p>
    </div>
  </Module>
);

export const COUNTDOWN_BLOCK: BlockDef = {
  type: "countdown",
  name: "Līdz brīvdienām",
  description: "Cik dienu līdz skolēnu brīvdienām vai tavam datumam.",
  icon: Hourglass,
  span: 1,
  multiple: true,
  variants: [
    { id: "big", name: "Tuvākās", description: "Lielais skaitlis līdz tuvākajām brīvdienām" },
    { id: "list", name: "Visas", description: "Nākamās brīvdienas ar datumiem" },
  ],
  options: [
    { key: "date", label: "Savs datums", kind: "text", default: "", placeholder: "18.06.2027.", hint: "Atstāj tukšu, lai skaitītu līdz valstī noteiktajām brīvdienām. Tavā skolā tās var atšķirties." },
    { key: "what", label: "Kas tajā notiek", kind: "text", default: "", placeholder: "Piemēram, eksāmens" },
  ],
  Component: Countdown,
};
