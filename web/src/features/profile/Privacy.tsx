// Settings -> "Datubāze un sinhronizācija" (#datubaze): manage what Noteklase may store in the server DB
// (preferences sync, anonymous class averages, calendar feeds) and delete stored account data from the server.
import { useQueryClient } from "@tanstack/react-query";
import { Database, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DB_OPTIONS } from "../../app/DbConsent";
import { deleteAllRemoteCalendars, deleteAllRemoteData, setDbConsent, useDbConsent, type DbConsent } from "../../lib/privacy";
import { stopSync } from "../../lib/sync";
import { LegalLinks } from "../../app/legalLinks";
import { Modal } from "../../ui/Modal";
import { Group, SettingRow, SwitchRow } from "./Settings";

interface Props {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}

function summary(c: DbConsent): string {
  const n = [c.prefs, c.classStats, c.calendars].filter(Boolean).length;
  if (n === 0) return "Izslēgts";
  if (n === 3) return "Viss ieslēgts";
  return `${n} no 3`;
}

export function PrivacySetting({ open, onOpen, onClose }: Props) {
  const qc = useQueryClient();
  const consent = useDbConsent();
  const [busy, setBusy] = useState(false);
  const anyOn = consent.prefs || consent.classStats || consent.calendars;

  async function toggle(key: "prefs" | "classStats" | "calendars", next: boolean) {
    setDbConsent({ [key]: next });
    if (key === "calendars" && !next) {
      await deleteAllRemoteCalendars();
      void qc.invalidateQueries({ queryKey: ["calendar-feeds"] });
    }
  }

  async function disableAll() {
    setBusy(true);
    try {
      stopSync();
      const hadCalendars = consent.calendars;
      setDbConsent({ prefs: false, classStats: false, calendars: false });
      if (hadCalendars) {
        await deleteAllRemoteCalendars();
        void qc.invalidateQueries({ queryKey: ["calendar-feeds"] });
      }
      toast.success("Datubāzes sinhronizācija izslēgta.");
    } finally {
      setBusy(false);
    }
  }

  async function wipeServerData() {
    setBusy(true);
    try {
      stopSync();
      setDbConsent({ prefs: false, classStats: false, calendars: false });
      const ok = await deleteAllRemoteData();
      void qc.invalidateQueries({ queryKey: ["calendar-feeds"] });
      if (ok) toast.success("Saglabātie dati no servera ir dzēsti.");
      else toast.error("Neizdevās dzēst datus no servera. Mēģini vēlreiz.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SettingRow icon={Database} label="Datubāze un sinhronizācija" value={summary(consent)} onClick={onOpen} />
      <Modal
        open={open}
        onClose={onClose}
        title="Datubāze un sinhronizācija"
        description="Izvēlies, ko Noteklase drīkst saglabāt servera datubāzē. Tavs lietotājvārds un parole nekad netiek saglabāti."
      >
        <div className="grid gap-5">
          <Group>
            {DB_OPTIONS.map((o) => (
              <SwitchRow
                key={o.key}
                icon={o.icon}
                label={o.label}
                hint={o.hint}
                checked={consent[o.key]}
                onChange={(v) => void toggle(o.key, v)}
              />
            ))}
          </Group>

          <p className="text-sm text-muted-foreground">
            Kad viss ir izslēgts, iestatījumi, piezīmes un izkārtojums glabājas tikai šajā ierīcē. Anonīmie klases vidējie rādītāji nav piesaistīti tavam kontam — izslēdzot tos, jauni dati vairs netiek koplietoti.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            {anyOn && (
              <Button variant="outline" className="pointer-coarse:h-11" disabled={busy} onClick={() => void disableAll()}>
                Izslēgt visu
              </Button>
            )}
            <Button variant="destructive" className="pointer-coarse:h-11" disabled={busy} onClick={() => void wipeServerData()}>
              <Trash2 aria-hidden /> Dzēst manus datus no servera
            </Button>
          </div>

          <LegalLinks className="text-sm text-muted-foreground" />
        </div>
      </Modal>
    </>
  );
}
