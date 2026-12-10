import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { tg } from "../lib/telegram";

const OPEN_DIALOG = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]';

/** True while any dialog (Modal, sheet, drawer, confirmation) is open. */
function useDialogOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!tg) return;
    const check = () => setOpen(!!document.querySelector(OPEN_DIALOG));
    const mo = new MutationObserver(check);
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-state"] });
    check();
    return () => mo.disconnect();
  }, []);
  return open;
}

/**
 * Inside Telegram, its header button goes back: it closes the open dialog, else returns to the previous page of
 * the app. With nowhere to go back to, Telegram shows its own "Close" instead (and Android's back button closes the app).
 */
export function TelegramBack() {
  const location = useLocation();
  const navigate = useNavigate();
  const dialog = useDialogOpen();
  // React Router numbers the entries it pushes; 0 is the page the app was opened on.
  const canGoBack = ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;
  const show = !!tg && (dialog || canGoBack);

  useEffect(() => {
    if (!tg) return;
    const back = tg.BackButton;
    if (!show) {
      back.hide();
      return;
    }
    // Radix dialogs close on Escape, which also runs their own close handlers (URL state, unsaved drafts).
    const onClick = () =>
      dialog ? document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })) : navigate(-1);
    back.onClick(onClick);
    back.show();
    return () => back.offClick(onClick);
  }, [show, dialog, navigate, location.key]);

  return null;
}
