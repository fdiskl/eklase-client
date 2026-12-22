// Pinned school links (shown at the top of Profile, synced to the account) and "add to the main page", which
// appends the link to a links block on the Today board.
import { childScope } from "../../lib/children";
import { store } from "../../lib/store";
import { getLayout, newBlock, setLayout } from "../today/layout/store";
import type { Link } from "./types";

type Pin = Pick<Link, "name" | "url">;
const pins = store<Pin[]>("ek.pinnedLinks", [], { sync: true });
/** A parent's: one list per child, whose schools have different links. */
const childPins = store<Record<string, Pin[]>>("ek.pinnedLinksByChild", {});
const NONE: Pin[] = [];

export function usePinned(): Pin[] {
  const own = pins.use();
  const byChild = childPins.use();
  const child = childScope();
  return child ? (byChild[child] ?? NONE) : own;
}
export const isPinned = (list: { url: string }[], x: { url: string }) => list.some((p) => p.url === x.url);

export function togglePin(x: Link) {
  const child = childScope();
  const cur = child ? (childPins.get()[child] ?? NONE) : pins.get();
  const next = isPinned(cur, x) ? cur.filter((p) => p.url !== x.url) : [...cur, { name: x.name.trim(), url: x.url }];
  if (child) childPins.set({ ...childPins.get(), [child]: next });
  else pins.set(next);
}

const line = (x: Pick<Link, "name" | "url">) => `${x.name.trim().replace(/[|\n]/g, " ")} | ${x.url}`;

/** Is the link already in one of the board's links blocks (typed in or pinned there)? */
export function onHome(layout: ReturnType<typeof getLayout>, x: { url: string }) {
  return layout.blocks.some((b) => b.type === "links" && String(b.options.links ?? "").split("\n").some((l) => l.endsWith(`| ${x.url}`) || l.trim() === x.url));
}

export function addToHome(x: Link) {
  const l = getLayout();
  if (onHome(l, x)) return;
  const i = l.blocks.findIndex((b) => b.type === "links");
  if (i < 0) {
    const nb = newBlock("links", "buttons", 1);
    nb.options = { links: line(x) };
    setLayout({ ...l, blocks: [...l.blocks, nb] });
    return;
  }
  const b = l.blocks[i];
  const cur = String(b.options.links ?? "").trim();
  const blocks = l.blocks.map((y, j) => (j === i ? { ...y, options: { ...y.options, links: cur ? `${cur}\n${line(x)}` : line(x) } } : y));
  setLayout({ ...l, blocks });
}
