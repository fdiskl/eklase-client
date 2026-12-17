// The Today page is a board of blocks the user arranges (Pielāgot). A block type is a `BlockDef` (registry.ts); what's
// on the board is a list of `BlockInstance`s saved on this device (store.ts).
import type { LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import type { DiaryDay, OpenLesson, TestScheduleDay } from "../../diary/types";
import type { DueTask } from "../../diary/plan";

export type Show = "all" | "phone" | "wide";
/** How a block is framed: heading on a rule (the default), a card, or no heading at all. */
export type Frame = "rule" | "card" | "bare";

export interface BlockInstance {
  id: string;
  type: string;
  variant: string;
  /** Columns it spans on wide screens; 0 = the full row. */
  span: number;
  /** Heading override; empty = the block's own. */
  title?: string;
  frame?: Frame;
  show?: Show;
  /** Fold to its heading on phones (blocks that support it). */
  fold?: boolean;
  options: Record<string, unknown>;
}

export interface Layout {
  /** Columns on wide screens; 0 = automatic (as many as fit). */
  columns: number;
  /** Space between blocks. */
  density: "compact" | "normal" | "airy";
  blocks: BlockInstance[];
}

export type OptionDef =
  | { key: string; label: string; kind: "select"; choices: { value: string | number; label: string }[]; default: string | number; hint?: string }
  | { key: string; label: string; kind: "toggle"; default: boolean; hint?: string }
  | { key: string; label: string; kind: "text"; default: string; multiline?: boolean; placeholder?: string; hint?: string; /** Kept and read, but not shown in the settings. */ hidden?: boolean }
  | { key: string; label: string; kind: "number"; default: number; min: number; max: number; step?: number; hint?: string };

export interface Variant {
  id: string;
  name: string;
  description?: string;
}

export interface BlockProps {
  block: BlockInstance;
  /** Option value, falling back to the def's default. */
  opt: <T = unknown>(key: string) => T;
  /** The board is being arranged: show an empty state instead of rendering nothing. */
  editing: boolean;
}

export interface BlockDef {
  type: string;
  name: string;
  /** One line for the "add block" gallery. */
  description: string;
  icon: LucideIcon;
  variants: Variant[];
  options?: OptionDef[];
  /** Default span when added (0 = full row). */
  span: number;
  /** Supports folding to its heading on phones; the default for `fold`. */
  fold?: boolean;
  /** Draws no heading of its own, so it has no title or frame settings. */
  headless?: boolean;
  /** Can be added more than once (e.g. notes). */
  multiple?: boolean;
  Component: ComponentType<BlockProps>;
}

/** What the Today page has already loaded, shared by the blocks (see TodayData in context.tsx). */
export interface TodayData {
  now: Date;
  /** This week's and next week's diary days. */
  days: DiaryDay[];
  lastWeek: DiaryDay[];
  schedule?: TestScheduleDay[];
  /** Homework by due date. */
  due: Map<string, DueTask[]>;
  /** Today while school's on, else the next school day. */
  day?: DiaryDay;
  /** Start of what's still ahead: today while school's on, otherwise tomorrow. */
  from: Date;
  /** School days from last week through next week, for stepping. */
  schoolDays: DiaryDay[];
  onOpen: (o: OpenLesson) => void;
}
