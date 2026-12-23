// The phone tab bar's own arrangement: which sections are in it and in what order (src/app/nav.ts).
// Opened from Profils (#josla) and from the phone's "Vairāk" page, or by holding a finger on the bar.
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "../ui/Controls";
import { Modal } from "../ui/Modal";
import { icons } from "./icons";
import { canAddTab, setNav, TABS, useNav, type NavItem } from "./nav";

const TOOL = "grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30";
const ROW = "flex min-h-12 items-center gap-1 border-b last:border-b-0";

export function DockEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tabs, more, ownTabs } = useNav();
  const ids = tabs.map((n) => n.to);
  const save = (next: string[]) => setNav({ tabs: next });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) save(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };
  const full = !canAddTab(tabs, more);
  return (
    <Modal open={open} onClose={onClose} title="Apakšējā josla" size="sm" footer={ownTabs && <Button onClick={() => setNav({ tabs: undefined })}>Atjaunot sākotnējo</Button>}>
      <div className="grid gap-6">
        <section>
          <h3 className="mb-1">Joslā</h3>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={ids} strategy={verticalListSortingStrategy}>
              {/* no-drag: otherwise the sheet itself would follow the finger. */}
              <ul className="-mx-2" data-vaul-no-drag>
                {tabs.map((n) => (
                  <TabRow key={n.to} n={n} last={tabs.length === 1} onRemove={() => save(ids.filter((x) => x !== n.to))} />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        </section>
        {more.length > 0 && (
          <section>
            <h3 className="mb-1">Zem “Vairāk”</h3>
            {full && <p className="text-sm text-muted-foreground">Joslā ietilpst {TABS}. Lai pievienotu citu, vispirms kādu izņem.</p>}
            <ul className="-mx-2">
              {more.map((n) => (
                <li key={n.to} className={ROW}>
                  <Name n={n} className="pl-3" />
                  <button type="button" className={TOOL} disabled={full} aria-label={`Pievienot joslai: ${n.label}`} title="Pievienot joslai" onClick={() => save([...ids, n.to])}>
                    <Plus aria-hidden size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );
}

function TabRow({ n, last, onRemove }: { n: NavItem; last: boolean; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: n.to });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn(ROW, isDragging && "relative z-10 rounded-md border-transparent bg-card shadow-(--shadow-pop)")}>
      <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} className={cn(TOOL, "cursor-grab touch-none active:cursor-grabbing")} aria-label={`Pārvietot: ${n.label}`} title="Vilkt, lai pārvietotu">
        <GripVertical aria-hidden size={18} />
      </button>
      <Name n={n} />
      <button type="button" className={TOOL} disabled={last} aria-label={`Izņemt no joslas: ${n.label}`} title="Izņemt no joslas" onClick={onRemove}>
        <Minus aria-hidden size={18} />
      </button>
    </li>
  );
}

function Name({ n, className }: { n: NavItem; className?: string }) {
  return (
    <span className={cn("flex min-w-0 flex-1 items-center gap-3 font-medium", className)}>
      <span className="text-muted-foreground">{icons[n.icon]}</span>
      <span className="truncate">{n.label}</span>
    </span>
  );
}
