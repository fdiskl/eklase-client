import { createContext, useContext } from "react";
import type { BlockInstance, TodayData } from "./types";

export const TodayContext = createContext<TodayData | null>(null);

/** Data the Today page loaded (diary weeks, test schedule, homework by due date…). Only inside Today's blocks. */
export function useToday(): TodayData {
  const v = useContext(TodayContext);
  if (!v) throw new Error("useToday outside Today");
  return v;
}

/** The block being rendered (title override, frame, fold), for `Module`. Null outside the board. */
export const BlockContext = createContext<{ block: BlockInstance; editing: boolean; foldable: boolean } | null>(null);
export const useBlockFrame = () => useContext(BlockContext);
