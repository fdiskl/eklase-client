import { useEffect } from "react";
import { toast } from "sonner";
import { chime, finish, useFocus } from "../features/today/focusTimer";

/** Says when the focus timer runs out, whatever page is open. */
export function FocusWatcher() {
  const { end } = useFocus();
  useEffect(() => {
    if (end == null) return;
    const check = () => {
      const done = finish();
      if (!done) return;
      chime();
      toast.success(done === "work" ? "Laiks beidzies, paņem pauzi" : "Pauze beigusies", { duration: 10_000 });
    };
    const id = setTimeout(check, Math.max(0, end - Date.now()) + 50);
    // Timers sleep with the device: look again on coming back.
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [end]);
  return null;
}
