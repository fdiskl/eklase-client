// The original Today modules as board blocks. Data comes from the page (useToday); each block keeps its own view state.
import { BellRing, BookCheck, CalendarDays, ClipboardList, Clock, Star } from "lucide-react";
import { useState } from "react";
import { addDays, parseDate, startOfDay } from "../../../lib/format";
import { useDoneAtOpen } from "../Homework";
import { Homework } from "../Homework";
import { useToday } from "../layout/context";
import type { BlockDef, BlockProps } from "../layout/types";
import { EmptyBlock } from "../Module";
import { Day, Grades, Notices, Tests } from "../modules";
import { NowNext } from "../NowNext";
import { upcomingTests } from "../upcoming";

function NowBlock({ block, editing }: BlockProps) {
  const { day, schedule, due, onOpen, now } = useToday();
  const shown = day && <NowNext day={day} schedule={schedule} due={due} onOpen={onOpen} now={now} variant={block.variant as "cards"} />;
  // NowNext renders nothing between days with nothing ahead; keep a placeholder while arranging.
  if (editing && !day) return <EmptyBlock title="Tagad" text="Šobrīd stundu nav." />;
  return shown || null;
}

function HomeworkBlock({ block, opt }: BlockProps) {
  const { due, from, onOpen, now } = useToday();
  const wasDone = useDoneAtOpen();
  const within = opt<number>("days");
  const until = within > 0 ? addDays(startOfDay(now), within + 1) : null;
  const items = [...due.values()].flat().filter((x) => {
    const d = parseDate(`${x.date}T00:00:00`);
    return d >= from && (!until || d < until);
  });
  return <Homework items={items} wasDone={wasDone} onOpen={onOpen} now={now} variant={block.variant as "list"} limit={opt<number>("max")} />;
}

function GradesBlock({ block, opt }: BlockProps) {
  const { now } = useToday();
  return <Grades now={now} variant={block.variant as "list"} max={opt<number>("max")} />;
}

function TestsBlock({ block, opt, editing }: BlockProps) {
  const { days, schedule, due, from, onOpen, now } = useToday();
  const tests = upcomingTests(days, schedule ?? [], due, from, addDays(startOfDay(now), opt<number>("days") + 1));
  if (!tests.length) return editing ? <EmptyBlock title="Pārbaudes darbi" text="Tuvākajā laikā pārbaudes darbu nav." /> : null;
  return <Tests tests={tests} onOpen={onOpen} now={now} variant={block.variant as "list"} max={opt<number>("max")} />;
}

function NoticesBlock({ opt, editing }: BlockProps) {
  const { days, lastWeek, now } = useToday();
  const shown = <Notices days={[...lastWeek, ...days]} now={now} within={opt<number>("days")} />;
  // Notices renders nothing when there's nothing to note; the board shows a placeholder behind it while arranging.
  return editing ? (
    <div className="grid [&>*]:col-start-1 [&>*]:row-start-1">
      <EmptyBlock title="Ņem vērā" text="Piezīmju, uzslavu un neattaisnotu kavējumu nav." />
      <div className="bg-background empty:hidden">{shown}</div>
    </div>
  ) : (
    shown
  );
}

function DayBlock({ block }: BlockProps) {
  const { day, schoolDays, schedule, due, onOpen, now } = useToday();
  // The block can step to other school days; null = the day in focus.
  const [picked, setPicked] = useState<string | null>(null);
  const shown = (picked && schoolDays.find((d) => d.date === picked)) || day;
  const at = shown ? schoolDays.findIndex((d) => d.date === shown.date) : -1;
  const step = (k: number) => {
    const to = schoolDays[at + k];
    return at >= 0 && to ? () => setPicked(to.date === day?.date ? null : to.date) : undefined;
  };
  if (!shown) return <EmptyBlock title="Stundas" text="Nākamajās divās nedēļās stundas nav ierakstītas." />;
  return <Day day={shown} schedule={schedule} due={due} onOpen={onOpen} now={now} onPrev={step(-1)} onNext={step(1)} variant={block.variant as "table"} />;
}

const days = (...n: number[]) => n.map((d) => ({ value: d, label: d === 0 ? "Visi" : `${d} ${d % 10 === 1 && d !== 11 ? "diena" : "dienas"}` }));
const counts = (...n: number[]) => n.map((d) => ({ value: d, label: d === 0 ? "Visi" : String(d) }));

export const CORE_BLOCKS: BlockDef[] = [
  {
    type: "now",
    name: "Tagad un pēc tam",
    description: "Stunda, kas notiek tagad, un nākamā: kabinets, laiks, mājasdarbi.",
    icon: Clock,
    span: 0,
    headless: true,
    variants: [
      { id: "cards", name: "Kartītes", description: "Divas kartītes blakus." },
      { id: "big", name: "Liela", description: "Pašreizējā stunda lielā kartītē ar laika joslu." },
      { id: "compact", name: "Rindas", description: "Katra stunda vienā rindā." },
    ],
    Component: NowBlock,
  },
  {
    type: "homework",
    name: "Mājasdarbi",
    description: "Kas jāizdara, ar atzīmēšanu, ka izdarīts.",
    icon: BookCheck,
    span: 1,
    fold: true,
    variants: [
      { id: "list", name: "Saraksts", description: "Priekšmets, termiņš un uzdevums." },
      { id: "compact", name: "Īss", description: "Tikai priekšmets un termiņš." },
      { id: "byday", name: "Pa dienām", description: "Sagrupēti pēc termiņa." },
    ],
    options: [
      { key: "days", label: "Rādīt termiņus", kind: "select", default: 0, choices: [{ value: 0, label: "Visus" }, ...days(1, 3, 7)] },
      { key: "max", label: "Rindas uzreiz", kind: "select", default: 8, choices: counts(0, 3, 5, 8) },
    ],
    Component: HomeworkBlock,
  },
  {
    type: "grades",
    name: "Pēdējās atzīmes",
    description: "Jaunākās atzīmes, jaunās pirmās.",
    icon: Star,
    span: 1,
    fold: true,
    variants: [
      { id: "list", name: "Saraksts", description: "Atzīme, priekšmets un par ko." },
      { id: "compact", name: "Īss", description: "Atzīme un priekšmets." },
      { id: "chips", name: "Žetoni", description: "Atzīmes rindā kā žetoni." },
    ],
    options: [{ key: "max", label: "Cik atzīmes", kind: "select", default: 5, choices: counts(3, 5, 8, 12) }],
    Component: GradesBlock,
  },
  {
    type: "tests",
    name: "Pārbaudes darbi",
    description: "Tuvākie pārbaudes darbi ar atpakaļskaitīšanu.",
    icon: ClipboardList,
    span: 1,
    fold: true,
    variants: [
      { id: "list", name: "Saraksts", description: "Ar tēmu un datumu." },
      { id: "compact", name: "Īss", description: "Priekšmets un cik dienas." },
    ],
    options: [
      { key: "days", label: "Cik tālu uz priekšu", kind: "select", default: 7, choices: days(3, 7, 14, 30) },
      { key: "max", label: "Rindas", kind: "select", default: 3, choices: counts(3, 5, 8) },
    ],
    Component: TestsBlock,
  },
  {
    type: "notices",
    name: "Ņem vērā",
    description: "Piezīmes, uzslavas, aizrādījumi un neattaisnoti kavējumi.",
    icon: BellRing,
    span: 1,
    variants: [{ id: "list", name: "Saraksts" }],
    options: [{ key: "days", label: "Cik dienas atpakaļ", kind: "select", default: 6, choices: days(3, 6, 14) }],
    Component: NoticesBlock,
  },
  {
    type: "day",
    name: "Dienas stundas",
    description: "Visa diena: tēmas un mājasdarbi, ar pāriešanu uz citām dienām.",
    icon: CalendarDays,
    span: 0,
    variants: [
      { id: "table", name: "Tabula", description: "Platā ekrānā tabula, telefonā laika josla." },
      { id: "timeline", name: "Laika josla", description: "Katra stunda kartītē, kā dienasgrāmatā." },
      { id: "compact", name: "Īss", description: "Viena rinda katrai stundai." },
    ],
    Component: DayBlock,
  },
];
