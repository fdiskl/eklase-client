// "Izvēlne": order and visibility of the sections, the page the app opens on, icon-only rail (src/app/nav.ts).
import { ArrowDown, ArrowUp, Eye, EyeOff, PanelBottom, PanelLeft } from "lucide-react";
import { Fragment } from "react";
import { cn } from "@/lib/utils";
import { DockEditor } from "../../app/DockEditor";
import { icons } from "../../app/icons";
import { NAV, PINNED, resetNav, setNav, useNav } from "../../app/nav";
import { Button, Switch } from "../../ui/Controls";
import { Modal } from "../../ui/Modal";
import { SettingRow } from "./Settings";

const TOOL = "grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30 pointer-coarse:size-11";

/** "Apakšējā josla": the phone tab bar, arranged apart from the menu's order. A row of its own on a phone; on a desktop it opens from the menu's dialog. */
export function DockSetting({ row, open, onOpen, onClose }: { row: boolean; open: boolean; onOpen: () => void; onClose: () => void }) {
  const { ownTabs } = useNav();
  return (
    <>
      {row && <SettingRow icon={PanelBottom} label="Apakšējā josla" value={ownTabs ? "Pielāgota" : undefined} onClick={onOpen} />}
      <DockEditor open={open} onClose={onClose} />
    </>
  );
}

export function MenuSetting({ open, onOpen, onClose, onDock }: { open: boolean; onOpen: () => void; onClose: () => void; onDock?: () => void }) {
  const { all, tabs, more, ownTabs, hidden, start, compact, changed } = useNav();
  // Only while the phone tab bar follows this order.
  const lastTab = more.length && !ownTabs ? tabs.at(-1)?.to : undefined;
  const order = all.map((n) => n.to);
  const move = (i: number, by: number) => {
    const next = [...order];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setNav({ order: next });
  };
  return (
    <>
      <SettingRow icon={PanelLeft} label="Izvēlne" value={changed || (onDock && ownTabs) ? "Pielāgota" : undefined} onClick={onOpen} />
      <Modal open={open} onClose={onClose} title="Izvēlne" footer={changed && <Button onClick={resetNav}>Atjaunot sākotnējo</Button>}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
          <ul className="-mx-2">
            {all.map((n, i) => {
              const off = hidden.has(n.to);
              return (
                <Fragment key={n.to}>
                  <li className="flex min-h-12 items-center gap-1 border-b px-2 last:border-b-0">
                    <span className={cn("flex min-w-0 flex-1 items-center gap-3 font-medium", off && "text-muted-foreground line-through")}>
                      <span className="text-muted-foreground max-[359px]:hidden">{icons[n.icon]}</span>
                      <span className="truncate">{n.label}</span>
                      {off && <span className="sr-only">(paslēpta)</span>}
                    </span>
                    {n.to !== PINNED && (
                      <button type="button" className={TOOL} aria-pressed={off} aria-label={`Paslēpt: ${n.label}`} title={off ? "Rādīt izvēlnē" : "Paslēpt"} onClick={() => setNav({ hidden: off ? [...hidden].filter((x) => x !== n.to) : [...hidden, n.to] })}>
                        {off ? <EyeOff aria-hidden size={18} /> : <Eye aria-hidden size={18} />}
                      </button>
                    )}
                    <button type="button" className={TOOL} aria-label={`Uz augšu: ${n.label}`} disabled={i === 0} onClick={() => move(i, -1)}>
                      <ArrowUp aria-hidden size={18} />
                    </button>
                    <button type="button" className={TOOL} aria-label={`Uz leju: ${n.label}`} disabled={i === all.length - 1} onClick={() => move(i, 1)}>
                      <ArrowDown aria-hidden size={18} />
                    </button>
                  </li>
                  {n.to === lastTab && <li className="border-b bg-muted px-2 py-1 text-sm text-muted-foreground">Telefonā zem “Vairāk”</li>}
                </Fragment>
              );
            })}
          </ul>
          {onDock && (
            <Button onClick={onDock}>
              <PanelBottom aria-hidden size={18} />
              Apakšējā josla telefonā
            </Button>
          )}
          <label className="grid gap-1.5">
            <span className="font-semibold">Atverot lietotni, rādīt</span>
            <select className="h-11 w-full rounded-lg bg-card px-3 text-base ring-1 ring-input outline-none focus-visible:ring-2 focus-visible:ring-ring" value={start} onChange={(e) => setNav({ start: e.target.value })}>
              {NAV.map((n) => (
                <option key={n.to} value={n.to}>
                  {n.label}
                </option>
              ))}
            </select>
          </label>
          <div className="max-[899px]:hidden">
            <Switch checked={compact} onChange={(v) => setNav({ compact: v })} label="Tikai ikonas" />
          </div>
        </div>
      </Modal>
    </>
  );
}
