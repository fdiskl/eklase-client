import { ChevronRight, PanelBottom, Search } from "lucide-react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { defaultPeriod, flatten, usePeriods, useStats } from "../features/attendance/data";
import { daysFromToday, untilLabel, useSchedule } from "../features/tests/data";
import { plural } from "../lib/format";
import { isParentUser } from "../lib/children";
import { useUser } from "../lib/queries";
import { Page } from "../ui/Page";
import { DockEditor } from "./DockEditor";
import { icons } from "./icons";
import { useNav } from "./nav";
import { openSearch } from "./Shell";
import { intent, preloadRoute } from "./preload";

/** Phone-only overflow menu for sections not in the tab bar. */
export default function More() {
  const qc = useQueryClient();
  const notes = useNotes();
  const { more } = useNav();
  const [editing, setEditing] = useState(false);
  return (
    <Page title="Vairāk">
      <button
        type="button"
        onClick={openSearch}
        className="mb-5 flex min-h-12 w-full items-center gap-3 rounded-xl bg-card px-4 text-left text-muted-foreground ring-1 ring-border hover:bg-accent"
      >
        <Search aria-hidden size={20} />
        <span>Meklēt</span>
      </button>
      {more.length > 0 && <ul className="overflow-hidden rounded-xl bg-card ring-1 ring-border">
        {more.map((n) => (
          <li key={n.to} className="border-b last:border-b-0">
            <Link to={n.to} {...intent(() => preloadRoute(qc, n.to))} className="flex min-h-16 items-center gap-3.5 px-4 py-2.5 hover:bg-accent focus-visible:-outline-offset-2">
              <span className="text-muted-foreground">{icons[n.icon]}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{n.label}</span>
                {/* Held open while loading (or when it failed), so rows don't move. */}
                {n.to in notes && <span className="line-clamp-2 text-sm text-muted-foreground">{notes[n.to] ?? " "}</span>}
              </span>
              <ChevronRight aria-hidden size={18} className="shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>}
      <button type="button" aria-haspopup="dialog" onClick={() => setEditing(true)} className="mt-5 flex min-h-12 w-full items-center gap-3 rounded-xl px-4 text-left text-muted-foreground hover:bg-accent min-[900px]:hidden">
        <PanelBottom aria-hidden size={20} />
        <span>Pielāgot apakšējo joslu</span>
      </button>
      <DockEditor open={editing} onClose={() => setEditing(false)} />
    </Page>
  );
}

/** A quiet line under each section, by route, from the same cache the pages use. */
function useNotes(): Record<string, string | undefined> {
  const tests = useSchedule().data;
  const periods = usePeriods().data;
  const period = periods && defaultPeriod(periods);
  const stats = useStats(period).data;
  const u = useUser().data;

  const next = tests?.filter((t) => daysFromToday(t.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0];
  const missed = stats && flatten(stats);
  const unjustified = missed?.filter((a) => a.reason === "unjustified").length;
  const where = period?.typeCode === "ptid_Semester" ? "šajā semestrī" : "šajā mācību gadā";
  return {
    // "When" first: a long subject name is what gets cut off.
    "/tests": tests && (next ? `Nākamais ${untilLabel(next.date)}: ${next.subject}` : "Tuvākajā laikā nav"),
    "/attendance":
      missed &&
      (!missed.length
        ? `Kavējumu ${where} nav`
        : `${plural(missed.length, "kavēta stunda", "kavētas stundas")}${unjustified ? `, ${unjustified} ${unjustified % 10 === 1 && unjustified % 100 !== 11 ? "neattaisnota" : "neattaisnotas"}` : ` ${where}`}`),
    "/news": "Ziņas, aptaujas un videotikšanās",
    "/profile": isParentUser(u) ? "Bērni, izskats un iestatījumi" : u && `${u.firstName} ${u.lastName}, ${u.class.name} klase`,
  };
}
