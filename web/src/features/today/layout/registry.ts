// Every block type the Today board can hold, in the order the "add block" gallery shows them.
import { CORE_BLOCKS } from "../blocks/core";
import { EXTRA_BLOCKS } from "../blocks/extra";
import type { BlockDef, BlockInstance } from "./types";

export const BLOCKS: BlockDef[] = [...CORE_BLOCKS, ...EXTRA_BLOCKS];
const byType = new Map(BLOCKS.map((d) => [d.type, d]));
export const blockDef = (type: string) => byType.get(type);

/** An option's value on a block, else the def's default. */
export function optionOf(def: BlockDef, block: BlockInstance, key: string): unknown {
  if (key in block.options) return block.options[key];
  return def.options?.find((o) => o.key === key)?.default;
}
