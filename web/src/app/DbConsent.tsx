// First-login consent screen: explains what Noteklase can store in the server database and lets the user
// opt in or disable preferences sync, anonymous class averages sharing, and calendar feeds before any DB write happens.
import { useQueryClient } from "@tanstack/react-query";
import { BarChart3, CalendarSync, Cloud } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Group, SwitchRow } from "../features/profile/Settings";
import { logout } from "../lib/api";
import { saveDbConsent } from "../lib/privacy";
import { PRIVACY } from "./legalLinks";
import { PAPER } from "./Login";
import { BrandMark } from "./Shell";

export const DB_OPTIONS = [
  {
    key: "prefs" as const,
    icon: Cloud,
    label: "Iestatījumu sinhronizācija",
    hint: "Tēma, sākumlapas izkārtojums, piezīmes, darāmie darbi, mērķi, krāsas un pieslēgšanās izvēle seko tavam kontam citās ierīcēs.",
  },
  {
    key: "classStats" as const,
    icon: BarChart3,
    label: "Anonīmi klases vidējie rādītāji",
    hint: "Ar Ģimenes komplektu anonīmi koplieto klases vidējos rezultātus, lai klasesbiedri bez tā redzētu salīdzinājumu ar klasi. Bez vārdiem vai tavas atzīmes.",
  },
  {
    key: "calendars" as const,
    icon: CalendarSync,
    label: "Kalendāra sinhronizācija",
    hint: "Ļauj saglabāt stundu un pārbaudes darbu sarakstu serverī, lai to abonētu Google, Outlook vai Apple kalendārā. Vienreizējs .ics fails strādā arī bez tā.",
  },
];

export function DbConsentPrompt() {
  const qc = useQueryClient();
  const [choice, setChoice] = useState({ prefs: true, classStats: true, calendars: true });
  const anyOn = choice.prefs || choice.classStats || choice.calendars;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-8" style={PAPER}>
      <main className="w-full max-w-[540px] rounded-2xl border bg-card p-6 shadow-(--shadow-pop) min-[480px]:p-8">
        <BrandMark className="size-11 rounded-xl text-2xl" />
        <h1 className="mt-5 text-2xl">Datu glabāšana serverī</h1>
        <p className="mt-2 text-muted-foreground">
          Noteklase var strādāt tikai tavā ierīcē vai papildus saglabāt izvēlētos datus servera datubāzē. Tavs lietotājvārds un parole nekad netiek saglabāti.
        </p>

        <div className="mt-6">
          <Group>
            {DB_OPTIONS.map((o) => (
              <SwitchRow
                key={o.key}
                icon={o.icon}
                label={o.label}
                hint={o.hint}
                checked={choice[o.key]}
                onChange={(v) => setChoice((prev) => ({ ...prev, [o.key]: v }))}
              />
            ))}
          </Group>
        </div>

        <p className="mt-4 text-sm text-muted-foreground">
          Šo izvēli jebkurā brīdī varēsi mainīt un dzēst saglabātos datus sadaļā Profils → Datubāze un sinhronizācija. Sīkāk:{" "}
          <a href={PRIVACY} className="underline underline-offset-2 hover:text-foreground">privātuma politika</a>.
        </p>
        <p className="mt-3 text-xs text-muted-foreground">
          Šī izvēle vēl nav saglabāta. Ja tā nevar tikt saglabāta šajā ierīcē vai kontā, piemēram, savienojuma pārtraukuma dēļ, šis logs var parādīties atkārtoti.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 min-[480px]:flex-row-reverse">
          <Button size="lg" className="h-11 text-base min-[480px]:flex-1" onClick={() => saveDbConsent(choice)}>
            {anyOn ? "Saglabāt un turpināt" : "Turpināt bez datubāzes"}
          </Button>
          {anyOn && (
            <Button
              variant="outline"
              size="lg"
              className="h-11 text-base"
              onClick={() => saveDbConsent({ prefs: false, classStats: false, calendars: false })}
            >
              Izslēgt visu
            </Button>
          )}
        </div>

        <Button
          variant="link"
          className="mt-3 h-11 px-0 text-muted-foreground"
          onClick={() => void logout().catch(() => qc.resetQueries())}
        >
          Iziet no konta
        </Button>
      </main>
    </div>
  );
}
