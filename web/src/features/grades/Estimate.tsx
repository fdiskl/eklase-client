import { CircleHelp } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fmtNum } from "../../lib/format";
import { PERCENT_SCALE } from "./stats";

/** Our own combined figure. Always says it is an estimate and how percentages were converted. */
export function Estimate({ value }: { value: number }) {
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
      <span>
        Kopā ar procentiem, mūsu aplēse: <b className="font-semibold text-foreground">{fmtNum(value, 2)}</b>
      </span>
      <EstimateHelp />
    </p>
  );
}

export function EstimateHelp() {
  return (
    <Popover>
      <PopoverTrigger className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:size-11" aria-label="Kā rēķināta aplēse">
        <CircleHelp aria-hidden size={16} />
      </PopoverTrigger>
      <PopoverContent className="w-80 max-w-[calc(100vw-2rem)] text-sm">
        <p>E-klase atzīmes un procentus rēķina atsevišķi, un kopēja skaitļa tur nav. Šī ir mūsu aplēse: katrs procentu vērtējums pārvērsts atzīmē pēc skalas, ko E-klase rāda pārbaudes darba pārskatā.</p>
        <dl className="mt-3 grid grid-cols-5 gap-y-2 text-center tabular-nums">
          {PERCENT_SCALE.map(([grade, from]) => (
            <div key={grade}>
              <dt className="font-semibold">{grade}</dt>
              <dd className="text-xs text-muted-foreground">no {from}%</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-muted-foreground">Skolotājs var lietot citu skalu vai procentus gala atzīmē neieskaitīt.</p>
      </PopoverContent>
    </Popover>
  );
}
