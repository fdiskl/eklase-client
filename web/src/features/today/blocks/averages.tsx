import { ChartNoAxesColumn } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { fmtNum } from "../../../lib/format";
import { subjectStyle, useSubjectColors } from "../../../lib/subjects";
import { SubjectDot } from "../../../ui/Card";
import { gradeBand } from "../../../ui/Grade";
import { Loading } from "../../../ui/States";
import { gradesOf, subjectSlug, useJournalReports, useJournals, useSelectedPeriod } from "../../grades/data";
import { fmtAvg } from "../../grades/format";
import { averages, mean, round2, sortValue } from "../../grades/stats";
import type { BlockDef, BlockProps } from "../layout/types";
import { LIST, Module, ROW } from "../Module";
import { choices, Nothing } from "./shared";

const TITLE = "Vidējās atzīmes";
const BAND = { top: "text-grade-top", good: "text-grade-good", mid: "text-grade-mid", low: "text-grade-low", none: "" };

interface Row {
  name: string;
  slug: string;
  /** Shown average ("8,44" / "56,0%"). */
  text: string;
  /** On a 1–10 scale (percentages converted), for sorting, bars and the colour band. */
  v: number;
  band: keyof typeof BAND;
}

function Averages({ block, opt, editing }: BlockProps) {
  useSubjectColors();
  const period = useSelectedPeriod();
  const journals = useJournals();
  const list = journals.data ?? [];
  const reports = useJournalReports(list, period.selected);
  const settled = !journals.isPending && !period.isPending && reports.every((r) => !r.isPending);

  const all: Row[] = list.flatMap((j, i) => {
    const grades = gradesOf(reports[i]?.data);
    const avg = averages(grades);
    const value = avg.numeric ?? avg.percent;
    if (value == null) return [];
    const scale = avg.numeric != null ? "numeric" : "percent";
    return [{ name: j.name, slug: subjectSlug(j), text: fmtAvg(value, scale), v: sortValue(grades), band: gradeBand(scale === "percent" ? `${value}%` : String(value)) }];
  });

  if (!settled) return <Module title={TITLE}><Loading lines={4} /></Module>;
  if (!all.length) return <Nothing editing={editing} title={TITLE} text="Šajā periodā vēl nav atzīmju." />;

  const sort = opt<string>("sort");
  const byName = (a: Row, b: Row) => a.name.localeCompare(b.name, "lv");
  const sorted = [...all].sort(sort === "high" ? (a, b) => b.v - a.v || byName(a, b) : sort === "low" ? (a, b) => a.v - b.v || byName(a, b) : byName);
  const max = Number(opt("max"));
  const rows = max ? sorted.slice(0, max) : sorted;
  const action = { to: "/grades", label: "Visas" };
  const label = period.selected?.label.toLocaleLowerCase("lv");

  if (block.variant === "overall") {
    // Our own figure: the mean of the subjects' averages, percentages converted to grades. Not E-klase's total.
    const overall = round2(mean(all.map((r) => r.v))!);
    const best = all.reduce((a, b) => (b.v > a.v ? b : a));
    const weak = all.reduce((a, b) => (b.v < a.v ? b : a));
    return (
      <Module title={TITLE} count={label} action={action}>
        <div className="py-3">
          <p className="text-sm text-muted-foreground">Aptuvens vidējais visos priekšmetos</p>
          <p className={cn("mt-1.5 mb-1 text-[length:var(--t-2xl)] leading-none font-bold tracking-tight tabular-nums", BAND[gradeBand(String(overall))])}>{fmtNum(overall, 2)}</p>
          <p className="text-sm text-muted-foreground">Mūsu aprēķins: priekšmetu vidējo vidējais. Tas var atšķirties no E-klases kopējā.</p>
        </div>
        {all.length > 1 && (
          <ul className={LIST}>
            {[
              { k: "Labākais", r: best },
              { k: "Vājākais", r: weak },
            ].map(({ k, r }) => (
              <li key={k}>
                <Link to={`/grades?s=${r.slug}`} className={cn(ROW, "min-h-12")}>
                  <span className="w-20 shrink-0 text-sm text-muted-foreground">{k}</span>
                  <span className="flex min-w-0 flex-1 items-center gap-2.5 font-semibold">
                    <SubjectDot name={r.name} />
                    <span className="truncate">{r.name}</span>
                  </span>
                  <span className={cn("font-semibold tabular-nums", BAND[r.band])}>{r.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Module>
    );
  }

  const bars = block.variant === "bars";
  return (
    <Module title={TITLE} count={label} action={action}>
      <ul className={LIST}>
        {rows.map((r) => (
          <li key={r.slug}>
            <Link to={`/grades?s=${r.slug}`} className={cn(ROW, bars && "min-h-12 flex-wrap gap-y-1.5")}>
              <span className="flex min-w-0 flex-1 items-center gap-2.5 font-semibold">
                <SubjectDot name={r.name} />
                <span className="truncate">{r.name}</span>
              </span>
              <span className={cn("shrink-0 font-semibold tabular-nums", BAND[r.band])}>{r.text}</span>
              {bars && (
                <span aria-hidden className="h-2 w-full overflow-hidden rounded-full bg-muted" style={subjectStyle(r.name)}>
                  <span className="block h-full rounded-full bg-(--subj)" style={{ width: `${Math.max(0, Math.min(10, r.v)) * 10}%` }} />
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </Module>
  );
}

export const AVERAGES_BLOCK: BlockDef = {
  type: "averages",
  name: "Vidējās atzīmes",
  description: "Vidējā atzīme katrā priekšmetā šajā periodā.",
  icon: ChartNoAxesColumn,
  span: 1,
  variants: [
    { id: "list", name: "Saraksts", description: "Priekšmets un vidējā, krāsota pēc līmeņa" },
    { id: "bars", name: "Joslas", description: "Horizontālas joslas no 1 līdz 10" },
    { id: "overall", name: "Kopā", description: "Viens aptuvens skaitlis, labākais un vājākais priekšmets" },
  ],
  options: [
    { key: "sort", label: "Kārtot", kind: "select", choices: [{ value: "name", label: "Pēc nosaukuma" }, { value: "high", label: "Augstākā vispirms" }, { value: "low", label: "Zemākā vispirms" }], default: "name" },
    { key: "max", label: "Cik priekšmetu rādīt", kind: "select", choices: [...choices(5, 8, 12), { value: 0, label: "Visus" }], default: 8 },
  ],
  Component: Averages,
};
