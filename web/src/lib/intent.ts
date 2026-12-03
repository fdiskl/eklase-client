/**
 * Props for a link or button that start `load` when the user shows intent: a short hover (so sweeping the pointer
 * across a list doesn't fetch everything), keyboard focus, or the start of a touch (~100 ms before the click).
 */
export function intent(load: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") timer = setTimeout(load, 60);
    },
    onPointerLeave: () => clearTimeout(timer),
    onFocus: load,
    onTouchStart: load,
  };
}
