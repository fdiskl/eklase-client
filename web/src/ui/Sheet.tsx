import { useEffect, useRef, type ReactNode } from "react";
import s from "./Sheet.module.css";

/**
 * Detail panel: slides up from the bottom on phones, in from the right on desktop.
 * Built on <dialog> for focus trapping, Esc to close and an accessible modal role.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={s.sheet}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="sheet-title"
    >
      {open && (
        <div className={s.inner}>
          <header className={s.head}>
            <h2 id="sheet-title" tabIndex={-1} autoFocus className={s.title}>
              {title}
            </h2>
            <button type="button" className={s.close} onClick={onClose} aria-label="Aizvērt">
              <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </header>
          <div className={s.body}>{children}</div>
        </div>
      )}
    </dialog>
  );
}
