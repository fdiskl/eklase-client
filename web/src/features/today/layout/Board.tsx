// The Today board: blocks in a grid, and while arranging, a frame around each with a drag handle and its settings.
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical, Settings2, X } from "lucide-react";
import { Component, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { BlockContext } from "./context";
import { blockDef, optionOf } from "./registry";
import { moveBlock } from "./store";
import type { BlockInstance, Layout } from "./types";

const GAPS: Record<Layout["density"], string> = {
  compact: "gap-x-8 gap-y-6",
  normal: "gap-x-14 gap-y-8 min-[900px]:gap-y-10",
  airy: "gap-x-16 gap-y-10 min-[900px]:gap-y-14",
};

/** grid-column for a block: its span, clamped to the columns there are; the full row in automatic mode unless 1. */
function column(span: number, columns: number) {
  if (span === 0 || (columns === 0 && span > 1)) return "1 / -1";
  return `span ${Math.min(span, columns || 1)} / span ${Math.min(span, columns || 1)}`;
}

export const SHOW_LABEL = { phone: "Tikai telefonā", wide: "Tikai platā ekrānā" } as const;

interface Props {
  layout: Layout;
  editing: boolean;
  onChange: (l: Layout) => void;
  onSettings: (id: string) => void;
  onRemove: (id: string) => void;
}

export function Board({ layout, editing, onChange, onSettings, onRemove }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const cols = layout.columns === 0 ? "repeat(auto-fit, minmax(min(100%, 18rem), 1fr))" : `repeat(${layout.columns}, minmax(0, 1fr))`;
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = layout.blocks.map((b) => b.id);
    onChange({ ...layout, blocks: arrayMove(layout.blocks, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))) });
  };

  const grid = (
    <div className={cn("grid grid-cols-1 items-start min-[900px]:grid-cols-(--cols)", GAPS[layout.density] ?? GAPS.normal)} style={{ "--cols": cols } as CSSProperties}>
      {layout.blocks.map((b, i) =>
        editing ? (
          <EditableBlock key={b.id} block={b} columns={layout.columns} first={i === 0} last={i === layout.blocks.length - 1} onMove={(by) => onChange(moveBlock(layout, b.id, by))} onSettings={() => onSettings(b.id)} onRemove={() => onRemove(b.id)} />
        ) : (
          <div key={b.id} className={cn("min-w-0 empty:hidden min-[900px]:col-(--col)", b.show === "phone" && "min-[900px]:hidden", b.show === "wide" && "max-[899px]:hidden")} style={{ "--col": column(b.span, layout.columns) } as CSSProperties}>
            <BlockView block={b} editing={false} />
          </div>
        ),
      )}
    </div>
  );

  if (!editing) return grid;
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={layout.blocks.map((b) => b.id)} strategy={rectSortingStrategy}>
        {grid}
      </SortableContext>
    </DndContext>
  );
}

export function BlockView({ block, editing }: { block: BlockInstance; editing: boolean }) {
  const def = blockDef(block.type);
  if (!def) return null;
  const variant = def.variants.some((v) => v.id === block.variant) ? block.variant : def.variants[0].id;
  const b = variant === block.variant ? block : { ...block, variant };
  return (
    <Guard key={JSON.stringify(b)} name={block.title?.trim() || def.name}>
      <BlockContext.Provider value={{ block: b, editing, foldable: !!def.fold }}>
        <def.Component block={b} editing={editing} opt={<T,>(k: string) => optionOf(def, b, k) as T} />
      </BlockContext.Provider>
    </Guard>
  );
}

const TOOL = "grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30 pointer-coarse:size-11";

function EditableBlock({ block, columns, first, last, onMove, onSettings, onRemove }: { block: BlockInstance; columns: number; first: boolean; last: boolean; onMove: (by: number) => void; onSettings: () => void; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  const def = blockDef(block.type);
  const name = block.title?.trim() || def?.name || block.type;
  const variant = def?.variants.find((v) => v.id === block.variant) ?? def?.variants[0];
  return (
    <div
      ref={setNodeRef}
      className={cn("relative min-w-0 rounded-xl border-2 border-dashed border-input bg-background min-[900px]:col-(--col)", isDragging && "z-10 border-solid border-primary shadow-(--shadow-pop)")}
      style={{ "--col": column(block.span, columns), transform: CSS.Translate.toString(transform), transition } as CSSProperties}
    >
      <div className="flex items-center gap-1 border-b border-dashed border-input px-1.5 py-1">
        <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Pārvietot: ${name}`} className={cn(TOOL, "cursor-grab touch-none active:cursor-grabbing")}>
          <GripVertical aria-hidden size={18} />
        </button>
        {/* The same as the settings button, for a bigger target; the gear is the one in the tab order. */}
        <button type="button" tabIndex={-1} aria-hidden className="flex min-w-0 flex-1 items-baseline gap-2 rounded-md px-1 py-1.5 text-left hover:bg-accent" onClick={onSettings}>
          <span className="truncate text-sm font-semibold">{name}</span>
          {variant && def!.variants.length > 1 && <span className="truncate text-sm text-muted-foreground max-[599px]:hidden">{variant.name}</span>}
          {block.show && block.show !== "all" && <span className="shrink-0 text-xs text-muted-foreground max-[599px]:hidden">{SHOW_LABEL[block.show]}</span>}
        </button>
        <button type="button" className={cn(TOOL, "min-[900px]:hidden")} aria-label={`Uz augšu: ${name}`} disabled={first} onClick={() => onMove(-1)}>
          <ArrowUp aria-hidden size={17} />
        </button>
        <button type="button" className={cn(TOOL, "min-[900px]:hidden")} aria-label={`Uz leju: ${name}`} disabled={last} onClick={() => onMove(1)}>
          <ArrowDown aria-hidden size={17} />
        </button>
        <button type="button" className={TOOL} aria-label={`Iestatījumi: ${name}`} onClick={onSettings}>
          <Settings2 aria-hidden size={18} />
        </button>
        {/* Phones remove a block from its settings: the buttons would leave its name no room. */}
        <button type="button" className={cn(TOOL, "hover:text-destructive max-[479px]:hidden")} aria-label={`Noņemt: ${name}`} onClick={onRemove}>
          <X aria-hidden size={18} />
        </button>
      </div>
      {/* A live preview: it can't be clicked into while arranging. */}
      <div inert className="pointer-events-none max-h-[32rem] overflow-hidden p-3 select-none min-[600px]:p-4">
        <BlockView block={block} editing />
      </div>
    </div>
  );
}

/** One broken block (odd data, a bug) shows a line instead of taking the whole page down. */
class Guard extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <p className="py-3 text-sm text-muted-foreground">Bloku „{this.props.name}” neizdevās parādīt.</p> : this.props.children;
  }
}
