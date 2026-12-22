// The Today board, saved on this device. Unknown block types (from a newer/older build) are dropped on load.
import { store } from "../../../lib/store";
import { blockDef } from "./registry";
import type { BlockInstance, Layout } from "./types";

const uid = () => Math.random().toString(36).slice(2, 9);

const b = (type: string, variant: string, span: number, extra: Partial<BlockInstance> = {}): BlockInstance => ({ id: uid(), type, variant, span, options: {}, ...extra });

export interface Preset {
  id: string;
  name: string;
  description: string;
  make: () => Layout;
}

export const PRESETS: Preset[] = [
  {
    id: "classic",
    name: "Klasisks",
    description: "Kas tagad, uzdevumi un atzīmes blakus, visa diena apakšā.",
    make: () => ({ columns: 0, density: "normal", blocks: [b("now", "cards", 0, { show: "phone" }), b("homework", "list", 1), b("grades", "list", 1), b("tests", "list", 1), b("notices", "list", 1), b("changes", "list", 1), b("day", "table", 0)] }),
  },
  {
    id: "focus",
    name: "Fokuss",
    description: "Tikai šī brīža stunda un dienas plāns.",
    make: () => ({ columns: 1, density: "airy", blocks: [b("now", "big", 0), b("day", "timeline", 0)] }),
  },
  {
    id: "compact",
    name: "Kompakts",
    description: "Viss vienā ekrānā: īsi saraksti trīs kolonnās.",
    make: () => ({ columns: 3, density: "compact", blocks: [b("now", "compact", 0), b("homework", "compact", 1), b("tests", "compact", 1), b("grades", "chips", 1), b("day", "compact", 2), b("notices", "list", 1)] }),
  },
  {
    id: "student",
    name: "Mācības",
    description: "Uzdevumi un pārbaudes darbi pirmajā vietā.",
    make: () => ({ columns: 2, density: "normal", blocks: [b("now", "cards", 0), b("homework", "byday", 1), b("tests", "list", 1, { options: { days: 14, max: 6 } }), b("day", "table", 0), b("grades", "list", 1), b("notices", "list", 1)] }),
  },
];

export const defaultLayout = () => PRESETS[0].make();

const saved = store<Layout | null>("ek.todayLayout", null, { sync: true });

const DEFAULT = defaultLayout();

/** A saved layout from another build (or hand-edited) made safe: unknown values fall back, broken blocks are dropped. */
function normalize(l: unknown): Layout {
  if (!l || typeof l !== "object" || !Array.isArray((l as Layout).blocks)) return DEFAULT;
  const x = l as Layout;
  const columns = Number.isInteger(x.columns) && x.columns >= 0 && x.columns <= 4 ? x.columns : 0;
  const density = (["compact", "normal", "airy"] as const).includes(x.density) ? x.density : "normal";
  const ids = new Set<string>();
  const blocks = x.blocks
    .filter((b): b is BlockInstance => !!b && typeof b === "object" && typeof b.type === "string" && !!blockDef(b.type))
    .map((b): BlockInstance => {
      const def = blockDef(b.type)!;
      const id = typeof b.id === "string" && b.id && !ids.has(b.id) ? b.id : uid();
      ids.add(id);
      const raw = b.options && typeof b.options === "object" && !Array.isArray(b.options) ? b.options : {};
      // Keep only option values the def would accept.
      const options = Object.fromEntries(
        (def.options ?? []).flatMap((o) => {
          const v = raw[o.key];
          const ok =
            o.kind === "select" ? o.choices.some((c) => c.value === v) : o.kind === "toggle" ? typeof v === "boolean" : o.kind === "text" ? typeof v === "string" : typeof v === "number" && v >= o.min && v <= o.max;
          return ok ? [[o.key, v]] : [];
        }),
      );
      return {
        id,
        type: b.type,
        variant: typeof b.variant === "string" ? b.variant : def.variants[0].id,
        span: Number.isInteger(b.span) && b.span >= 0 && b.span <= 4 ? b.span : def.span,
        title: typeof b.title === "string" ? b.title : undefined,
        frame: b.frame === "card" || b.frame === "bare" ? b.frame : undefined,
        show: b.show === "phone" || b.show === "wide" ? b.show : undefined,
        fold: typeof b.fold === "boolean" ? b.fold : undefined,
        options,
      };
    });
  return { columns, density, blocks };
}

let lastRaw: Layout | null | undefined;
let lastNorm: Layout = DEFAULT;
const norm = (raw: Layout | null) => {
  if (raw !== lastRaw) [lastRaw, lastNorm] = [raw, raw === null ? DEFAULT : normalize(raw)];
  return lastNorm;
};
export const useLayout = (): Layout => norm(saved.use());
export const getLayout = () => norm(saved.get());
export const setLayout = (l: Layout) => saved.set(l);
export const resetLayout = () => saved.set(null);
export const isCustomized = () => saved.get() !== null;

export const newBlock = (type: string, variant: string, span: number, fold?: boolean): BlockInstance => b(type, variant, span, fold === undefined ? {} : { fold });

export function updateBlock(l: Layout, id: string, patch: Partial<BlockInstance>): Layout {
  return { ...l, blocks: l.blocks.map((x) => (x.id === id ? { ...x, ...patch } : x)) };
}

export function moveBlock(l: Layout, id: string, by: number): Layout {
  const i = l.blocks.findIndex((x) => x.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= l.blocks.length) return l;
  const blocks = [...l.blocks];
  const [x] = blocks.splice(i, 1);
  blocks.splice(j, 0, x);
  return { ...l, blocks };
}

export const cloneBlock = (x: BlockInstance): BlockInstance => ({ ...x, id: uid(), options: { ...x.options } });
