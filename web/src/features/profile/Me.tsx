// "Vārds un avatārs": nickname, avatar emoji and the app's own title (src/lib/me.ts).
import { Smile } from "lucide-react";
import type { ReactNode } from "react";
import { APP_NAME } from "../../app/Shell";
import { isParentUser } from "../../lib/children";
import { setMe, useMe } from "../../lib/me";
import type { User } from "../../lib/types";
import { Avatar } from "../../ui/Avatar";
import { Button } from "../../ui/Controls";
import { EmojiField } from "../../ui/EmojiField";
import { Modal } from "../../ui/Modal";
import { SettingRow } from "./Settings";

const AVATARS = ["😀", "😎", "🤓", "🥷", "🦊", "🐱", "🐶", "🐸", "🦉", "🐝", "🌻", "🍀", "⚽", "🎧", "🎨", "🚀"];
export const INPUT = "h-11 w-full rounded-lg bg-card px-3 text-base ring-1 ring-input outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring";

export function MeSetting({ u, row, open, onOpen, onClose }: { u: User; row: boolean; open: boolean; onOpen: () => void; onClose: () => void }) {
  const me = useMe();
  const name = me.name.trim();
  const changed = !!(name || me.emoji || me.app.trim());
  // One nickname for the account would rename every child, so a parent only names the app.
  const parent = isParentUser(u);
  return (
    <>
      {/* On a desktop a student opens this from the pencil beside their name instead. */}
      {row && <SettingRow icon={Smile} label={parent ? "Lietotnes nosaukums" : "Vārds un avatārs"} value={parent ? me.app.trim() || APP_NAME : [me.emoji, name].filter(Boolean).join(" ") || undefined} onClick={onOpen} />}
      <Modal
        open={open}
        onClose={onClose}
        title={parent ? "Lietotnes nosaukums" : "Vārds un avatārs"}
        description={parent ? "To redzi tikai tu." : "To redzi tikai tu. Skolotājiem un vēstulēs paliek vārds no E-klases."}
        footer={changed && <Button onClick={() => setMe({ name: "", emoji: "", app: "" })}>Atjaunot sākotnējo</Button>}
      >
        <div className="grid gap-6">
          {!parent && (
            <div className="flex items-center gap-4">
              <Avatar first={u.firstName} last={u.lastName} className="size-16 bg-primary/8 text-xl font-bold text-primary" emojiClass="text-4xl" />
              <Field label="Kā tevi saukt">
                <input className={INPUT} value={me.name} maxLength={40} placeholder={`${u.firstName} ${u.lastName}`} autoComplete="off" onChange={(e) => setMe({ name: e.target.value })} />
              </Field>
            </div>
          )}
          {!parent && (
            <section className="grid gap-2">
              <h3>Avatārs</h3>
              <EmojiField label="Avatārs" value={me.emoji} onChange={(emoji) => setMe({ emoji })} options={AVATARS} />
            </section>
          )}
          <Field label="Lietotnes nosaukums" hint="Redzams izvēlnes augšā datorā un pārlūka cilnē.">
            <input className={INPUT} value={me.app} maxLength={24} placeholder={APP_NAME} autoComplete="off" onChange={(e) => setMe({ app: e.target.value })} />
          </Field>
        </div>
      </Modal>
    </>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 flex-1 gap-1.5">
      <span className="font-semibold">{label}</span>
      {children}
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
    </label>
  );
}
