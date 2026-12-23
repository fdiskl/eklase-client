import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";

const HOLD = 500;
/** How far a finger may drift and still count as holding still. */
const DRIFT = 8;

/**
 * Holding a finger still on an element. Everything else stays what it was: a tap ends before the hold does, and a
 * slide, a second finger, or a gesture the system takes over (home swipe) calls it off. After a hold, the click that
 * comes from lifting the finger is swallowed, so the link underneath doesn't open. A mouse is ignored.
 */
export function useLongPress(onHold: () => void) {
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const held = useRef(false);
  const touch = useRef(false);
  const cancel = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };
  useEffect(() => {
    // The app going to the background mid-press must not count as holding.
    document.addEventListener("visibilitychange", cancel);
    return () => {
      document.removeEventListener("visibilitychange", cancel);
      cancel();
    };
  }, []);
  return {
    onPointerDown: (e: PointerEvent) => {
      cancel();
      touch.current = e.pointerType !== "mouse";
      if (!touch.current || !e.isPrimary) return;
      held.current = false;
      const timer = window.setTimeout(() => {
        press.current = null;
        held.current = true;
        navigator.vibrate?.(10);
        onHold();
      }, HOLD);
      press.current = { timer, x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: PointerEvent) => {
      const p = press.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRIFT) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onClickCapture: (e: MouseEvent) => {
      // detail 0 is a keyboard or screen reader click, never the end of a hold.
      if (!held.current || e.detail === 0) return;
      held.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
    // The browser's own long-press menu for links; a mouse keeps its right click.
    onContextMenu: (e: MouseEvent) => {
      if (touch.current) e.preventDefault();
    },
  };
}
