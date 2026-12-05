import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Modal } from "../ui/Modal";
import { ACTIONS, bindings, keyLabels, useShortcutOverrides } from "./shortcuts";

/** A key combo as keycaps. */
export function Keys({ combo, className }: { combo: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      {keyLabels(combo).map((k, i) => (
        <kbd key={i} className="grid h-6 min-w-6 place-items-center rounded-md border border-b-2 bg-muted px-1.5 font-sans text-xs font-semibold text-foreground">
          {k}
        </kbd>
      ))}
    </span>
  );
}

/** Actions in their groups, in list order. */
export const grouped = () => [...new Set(ACTIONS.map((a) => a.group))].map((g) => ({ group: g, actions: ACTIONS.filter((a) => a.group === g) }));

/** "?": what each key does, with a link to change them. */
export function ShortcutsHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  const b = bindings(useShortcutOverrides());
  return (
    <Modal open={open} onClose={onClose} title="Īsinājumtaustiņi" size="sm">
      <div className="grid gap-5">
        {grouped().map(({ group, actions }) => {
          const on = actions.filter((a) => b[a.id]);
          if (!on.length) return null;
          return (
            <section key={group}>
              <h3 className="mb-1.5 text-sm text-muted-foreground">{group}</h3>
              <dl className="grid gap-1.5">
                {on.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-4">
                    <dt>{a.label}</dt>
                    <dd>
                      <Keys combo={b[a.id]!} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          );
        })}
        <p className="text-sm text-muted-foreground">
          <Link to="/profile#isinajumi" onClick={onClose} className="font-medium text-primary underline-offset-4 hover:underline">
            Mainīt taustiņus
          </Link>{" "}
          profilā.
        </p>
      </div>
    </Modal>
  );
}
