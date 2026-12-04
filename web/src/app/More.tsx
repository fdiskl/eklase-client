import { ChevronRight } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Page } from "../ui/Page";
import { icons } from "./icons";
import { NAV } from "./nav";
import { intent, preloadRoute } from "./preload";

/** Phone-only overflow menu for sections not in the tab bar. */
export default function More() {
  const qc = useQueryClient();
  return (
    <Page title="Vairāk">
      <ul className="overflow-hidden rounded-xl bg-card ring-1 ring-border">
        {NAV.filter((n) => !n.tab).map((n) => (
          <li key={n.to} className="border-b last:border-b-0">
            <Link to={n.to} {...intent(() => preloadRoute(qc, n.to))} className="flex min-h-14 items-center gap-3.5 px-4 py-2.5 font-medium hover:bg-accent focus-visible:-outline-offset-2">
              <span className="text-muted-foreground">{icons[n.icon]}</span>
              <span className="flex-1">{n.label}</span>
              <ChevronRight aria-hidden size={18} className="text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}
