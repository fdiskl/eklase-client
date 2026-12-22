import { MonitorSmartphone, Share, SquarePlus } from "lucide-react";
import { install, isApple, useInstallState } from "../../lib/install";
import { Modal } from "../../ui/Modal";
import { Group, SettingRow } from "./Settings";

/** Adding the app to the home screen: the browser's own question where there is one, else how to do it by hand. */
export function InstallSetting({ open, onOpen, onClose }: { open: boolean; onOpen: () => void; onClose: () => void }) {
  const state = useInstallState();
  if (state === "none") return null;
  return (
    <>
      <Group title="Lietotne">
        <SettingRow icon={MonitorSmartphone} label="Pievienot sākuma ekrānam" onClick={() => (state === "ready" ? void install() : onOpen())} />
      </Group>
      <Modal open={open} onClose={onClose} title="Pievienot sākuma ekrānam" description="Noteklase atvērsies kā atsevišķa lietotne, bez pārlūka joslām." size="sm">
        {isApple() ? (
          <ol className="grid list-decimal gap-3 pl-5">
            <li>
              Pārlūkā Safari pieskaries <b>Kopīgot</b> <Share aria-hidden size={18} className="inline align-[-3px]" />.
            </li>
            <li>
              Izvēlies <b>Pievienot sākuma ekrānam</b> <SquarePlus aria-hidden size={18} className="inline align-[-3px]" />.
            </li>
            <li>Apstiprini ar <b>Pievienot</b>.</li>
          </ol>
        ) : (
          <p>
            Atver pārlūka izvēlni un izvēlies <b>Instalēt lietotni</b> vai <b>Pievienot sākuma ekrānam</b>. Ja tādas iespējas nav, pamēģini pārlūkā Chrome vai Edge.
          </p>
        )}
      </Modal>
    </>
  );
}
