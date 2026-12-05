// "Īsinājumtaustiņi": change the key for each shortcut (src/app/shortcuts.ts). Stored on this device.
import { Keyboard } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { bindings, comboOf, resetBindings, setBinding, useShortcutOverrides } from "../../app/shortcuts";
import { grouped, Keys } from "../../app/ShortcutsHelp";
import { Modal } from "../../ui/Modal";
import { SettingRow } from "./Settings";

export function ShortcutsSetting({ open, onOpen, onClose }: { open: boolean; onOpen: () => void; onClose: () => void }) {
  const overrides = useShortcutOverrides();
  const b = bindings(overrides);
  const changed = Object.keys(overrides).length > 0;
  const [recording, setRecording] = useState<string | null>(null);

  // While waiting for a key, catch it before anything else (Radix closes the dialog on Escape in the capture phase).
  useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") return setRecording(null);
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") return setRecording(null);
      if (e.key === "Backspace" || e.key === "Delete") {
        setBinding(recording, null);
        return setRecording(null);
      }
      const combo = comboOf(e);
      if (!combo) return;
      const taken = setBinding(recording, combo);
      if (taken) toast(`${taken.label}: taustiņš noņemts`);
      setRecording(null);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [recording]);

  const close = () => {
    setRecording(null);
    onClose();
  };

  return (
    <>
      <SettingRow icon={Keyboard} label="Īsinājumtaustiņi" value={changed ? "Mainīti" : "Noklusētie"} onClick={onOpen} />
      <Modal
        open={open}
        onClose={close}
        title="Īsinājumtaustiņi"
        description="Izvēlies darbību un nospied jauno taustiņu. Backspace to izslēdz, Esc atceļ. Iestatījumi glabājas tikai šajā ierīcē."
        footer={
          changed && (
            <Button variant="ghost" onClick={() => (setRecording(null), resetBindings())}>
              Atjaunot noklusētos
            </Button>
          )
        }
      >
        <div className="grid gap-6">
          {grouped().map(({ group, actions }) => (
            <section key={group}>
              <h3 className="mb-1">{group}</h3>
              <ul className="-mx-2">
                {actions.map((a) => {
                  const rec = recording === a.id;
                  const combo = b[a.id];
                  return (
                    <li key={a.id} className="border-b last:border-b-0">
                      <button
                        type="button"
                        className={cn("flex min-h-12 w-full items-center justify-between gap-4 rounded-md px-2 text-left hover:bg-accent", rec && "bg-primary/8 hover:bg-primary/8")}
                        aria-pressed={rec}
                        onClick={() => setRecording(rec ? null : a.id)}
                        onBlur={() => rec && setRecording(null)}
                      >
                        <span className="font-medium">{a.label}</span>
                        {rec ? (
                          <span className="text-sm text-primary" aria-live="polite">
                            Nospied taustiņu…
                          </span>
                        ) : combo ? (
                          <Keys combo={combo} />
                        ) : (
                          <span className="text-sm text-muted-foreground">Izslēgts</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </Modal>
    </>
  );
}
