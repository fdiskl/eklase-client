import { lazy, useState, type ComponentType } from "react";

/**
 * React.lazy that renders at once if the code was preloaded. Plain lazy suspends on its first render even then, and
 * React keeps a shown Suspense fallback up for ~300 ms, so every page opened that much later than it could.
 */
export function preloadable<P extends object>(load: () => Promise<ComponentType<P>>) {
  let Ready: ComponentType<P> | undefined;
  let pending: Promise<ComponentType<P>> | undefined;
  const preload = () =>
    (pending ??= load().then(
      (C) => (Ready = C),
      (e) => {
        pending = undefined;
        throw e;
      },
    ));
  const Lazy = lazy(() => preload().then((C) => ({ default: C }))) as unknown as ComponentType<P>;
  function Preloadable(props: P) {
    // Picked once per mount: swapping later would remount the page.
    const [C] = useState<ComponentType<P>>(() => Ready ?? Lazy);
    return <C {...props} />;
  }
  return Object.assign(Preloadable, { preload });
}
