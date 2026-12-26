// Where class numbers come from for accounts without the Ģimenes komplekts (grades/shared.ts), and the help that says so.
import { said } from "../../lib/children";
import { CircleHelp } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "../../ui/Modal";

/** Question-mark button that opens the explanation. */
export function SharedHelpButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="icon-lg" aria-label="Kā rādām klases statistiku" onClick={() => setOpen(true)} className={className ?? "text-muted-foreground pointer-coarse:size-11"}>
        <CircleHelp aria-hidden />
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} size="sm" title="No kurienes klases statistika">
        <div className="grid gap-3 pb-2 text-[0.9375rem] leading-relaxed">
          <p>E-klase priekšmetu vidējās un salīdzinājumu ar klasi rāda tikai ar Ģimenes komplektu. Šim kontam tā nav, tāpēc:</p>
          <ul className="grid list-disc gap-2 pl-5">
            <li>{said("Tavas", "Bērna")} atzīmes un vidējās saliekam no dienasgrāmatas, kas pieejama visiem.</li>
            <li>
              Klases vidējās katrā priekšmetā un kopā, kā arī to sadalījumu ņemam no klasesbiedriem, kuriem ir Ģimenes komplekts un kuri lieto šo
              lietotni. Tie ir anonīmi: tikai klases vidējais un visu vidējo saraksts, bez vārdiem. {said("Tavu vietu tajā nosakām pēc tavas vidējās.", "Vietu tajā nosakām pēc bērna vidējās.")}
            </li>
            <li>Ja neviens šāds klasesbiedrs lietotni nelieto, salīdzinājuma ar klasi nav un {said("redzi tikai savas vidējās", "redzamas tikai bērna vidējās")}.</li>
            <li>Klases rezultātus atsevišķiem darbiem E-klase dod visiem, tos redzi, atverot atzīmi.</li>
          </ul>
          <p className="text-sm text-muted-foreground">Klases dati var būt dažas dienas veci, tāpēc vidējās var nedaudz atšķirties no E-klases. Koplietošanu var jebkurā brīdī ieslēgt vai izslēgt sadaļā Profils → Datubāze un sinhronizācija.</p>
        </div>
      </Modal>
    </>
  );
}
