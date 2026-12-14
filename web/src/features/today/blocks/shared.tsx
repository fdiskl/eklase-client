import type { ReactNode } from "react";
import type { BlockProps } from "../layout/types";
import { EmptyBlock } from "../Module";

/** Nothing to show: hidden on the board, an explained placeholder while arranging. */
export function Nothing({ editing, title, text }: Pick<BlockProps, "editing"> & { title: string; text: string }): ReactNode {
  return editing ? <EmptyBlock title={title} text={text} /> : null;
}

export const choices = (...xs: (string | number)[]) => xs.map((x) => ({ value: x, label: String(x) }));
