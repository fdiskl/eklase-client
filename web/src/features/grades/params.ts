// Modals that live in a search param. Opening pushes a history entry, so Back closes; closing goes back to that entry,
// or (after opening a shared link, where there is nothing to go back to) removes the param in place.
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

export function useModalParam(key: string, extras: string[] = []) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const value = params.get(key);

  const open = (v: string, extra: Record<string, string> = {}) =>
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        n.set(key, v);
        for (const k of extras) n.delete(k);
        for (const [k, x] of Object.entries(extra)) n.set(k, x);
        return n;
      },
      // Going from one item straight to another in the same modal shouldn't pile up history.
      value == null ? { state: { modal: key } } : { replace: true, state },
    );

  const close = () => {
    if (value == null) return;
    if ((state as { modal?: string } | null)?.modal === key) return navigate(-1);
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        for (const k of [key, ...extras]) n.delete(k);
        return n;
      },
      { replace: true },
    );
  };

  return { value, open, close };
}

/** Switch a view in place (tab, period) without adding history and without losing what Back should close. */
export function useViewParam(key: string) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const set = (v: string | null) =>
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        if (v == null) n.delete(key);
        else n.set(key, v);
        return n;
      },
      { replace: true, state },
    );
  return [params.get(key), set] as const;
}
