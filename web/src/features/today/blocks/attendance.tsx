import { CalendarX2 } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useSubjectColors } from "../../../lib/subjects";
import { Subject } from "../../../ui/Card";
import { Query } from "../../../ui/States";
import { defaultPeriod, flatten, REASON, usePeriods, useStats } from "../../attendance/data";
import { cap } from "../../diary/data";
import { dueLabel } from "../../diary/plan";
import type { BlockDef, BlockProps } from "../layout/types";
import { useToday } from "../layout/context";
import { LIST, Module, ROW } from "../Module";
import { choices, Nothing } from "./shared";

const TITLE = "Kavējumi";

function Attendance({ block, opt, editing }: BlockProps) {
  useSubjectColors();
  const { now } = useToday();
  const periods = usePeriods();
  const period = periods.data && defaultPeriod(periods.data);
  const stats = useStats(period);
  const absences = stats.data ? flatten(stats.data) : [];
  if (stats.isSuccess && !absences.length && block.variant === "recent") return <Nothing editing={editing} title={TITLE} text="Šajā periodā kavējumu nav." />;
  if (periods.isSuccess && !period) return <Nothing editing={editing} title={TITLE} text="Nav perioda, par ko rādīt kavējumus." />;

  return (
    <Module title={TITLE} count={period?.name} action={{ to: "/attendance", label: "Visi" }}>
      <Query q={stats}>
        {() => {
          if (block.variant === "recent")
            return (
              <ul className={LIST}>
                {absences.slice(0, Number(opt("count"))).map((a) => (
                  <li key={a.id}>
                    <Link to="/attendance" className={cn(ROW, "min-h-12")}>
                      <Subject name={a.subject} className="min-w-0 flex-1 font-semibold" />
                      <span className="shrink-0 text-right text-sm text-muted-foreground">
                        <span className="block">{cap(dueLabel(a.date, now))}</span>
                        <span className={cn("block", a.reason === "unjustified" && "font-semibold text-destructive")}>{REASON[a.reason].short}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            );
          const n = (r: string) => absences.filter((a) => a.reason === r).length;
          const figures = [
            { label: "Kopā", n: absences.length },
            { label: "Slimība", n: n("sickness") },
            { label: "Cits iemesls", n: n("other") },
            { label: "Neattaisnoti", n: n("unjustified"), warn: true },
          ];
          return (
            <Link to="/attendance" className="-mx-2 grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg px-2 py-3 hover:bg-accent">
              {figures.map((f) => (
                <span key={f.label} className="min-w-0">
                  <span className={cn("block text-2xl leading-tight font-bold tabular-nums", f.warn && f.n > 0 && "text-destructive")}>{f.n}</span>
                  <span className="block text-sm leading-snug text-muted-foreground">{f.label}</span>
                </span>
              ))}
            </Link>
          );
        }}
      </Query>
    </Module>
  );
}

export const ATTENDANCE_BLOCK: BlockDef = {
  type: "attendance",
  name: "Kavējumi",
  description: "Kavēto stundu skaits šajā periodā vai pēdējie kavējumi.",
  icon: CalendarX2,
  span: 1,
  variants: [
    { id: "summary", name: "Kopsavilkums", description: "Skaits pa iemesliem" },
    { id: "recent", name: "Pēdējie", description: "Nesen kavētās stundas" },
  ],
  options: [{ key: "count", label: "Cik kavējumu rādīt (pēdējie)", kind: "select", choices: choices(3, 5, 8), default: 5 }],
  Component: Attendance,
};
