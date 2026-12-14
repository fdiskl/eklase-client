import { Mail } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { plural } from "../../../lib/format";
import { Query } from "../../../ui/States";
import { listDate, sender, subjectOf } from "../../mail/format";
import { useFolderIds, useFolderMessages } from "../../mail/queries";
import type { MailMessage } from "../../mail/types";
import type { BlockDef, BlockProps } from "../layout/types";
import { useToday } from "../layout/context";
import { LIST, Module, ROW } from "../Module";
import { choices, Nothing } from "./shared";

const TITLE = "Pasts";
const UNREAD = "standardType_fmft_unread";
const href = (m: MailMessage) => `/mail/${m.id}?f=unread`;
const who = (m: MailMessage) => sender(m).name || "Nezināms sūtītājs";
const unreadCount = (n: number) => plural(n, "nelasīta vēstule", "nelasītas vēstules");

function MailBlock({ block, opt, editing }: BlockProps) {
  const ids = useFolderIds(UNREAD);
  const { now } = useToday();
  const list = useFolderMessages(UNREAD, ids.data);
  const total = ids.data?.length ?? 0;
  if (ids.isSuccess && !total) return <Nothing editing={editing} title={TITLE} text="Nelasītu vēstuļu nav." />;
  const messages = (list.data?.pages.flat() ?? []);
  const action = { to: "/mail?f=unread", label: "Visas" };

  if (block.variant === "count")
    return (
      <Module title={TITLE} action={action}>
        <Query q={list}>
          {() => {
            const last = messages[0];
            return (
              <Link to={last ? href(last) : "/mail"} className={cn(ROW, "min-h-0 items-start gap-4 py-3")}>
                <span className="text-[length:var(--t-2xl)] leading-none font-bold tracking-tight tabular-nums">{total}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{unreadCount(total).replace(/^\d+ /, "")}</span>
                  {last && (
                    <span className="block text-[0.9375rem] leading-snug text-muted-foreground">
                      <span className="line-clamp-1">Jaunākā no {who(last)}</span>
                      <span className="line-clamp-1">{subjectOf(last)}</span>
                    </span>
                  )}
                </span>
              </Link>
            );
          }}
        </Query>
      </Module>
    );

  const count = Number(opt("count"));
  return (
    <Module title={TITLE} count={total ? unreadCount(total) : undefined} action={action}>
      <Query q={list}>
        {() => (
          <ul className={LIST}>
            {messages.slice(0, count).map((m) => (
              <li key={m.id}>
                <Link to={href(m)} className={ROW}>
                  <span aria-label="Nelasīta" className="size-2.5 shrink-0 rounded-full bg-urgent" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{who(m)}</span>
                    <span className="block truncate text-[0.9375rem] leading-snug text-muted-foreground">{subjectOf(m)}</span>
                  </span>
                  <span className="shrink-0 text-sm text-muted-foreground">{listDate(m.timeCreated, now)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Query>
    </Module>
  );
}

export const MAIL_BLOCK: BlockDef = {
  type: "mail",
  name: "Pasts",
  description: "Nelasītās vēstules no skolotājiem un skolas.",
  icon: Mail,
  span: 1,
  variants: [
    { id: "list", name: "Saraksts", description: "Sūtītājs, tēma un datums" },
    { id: "count", name: "Skaitlis", description: "Nelasīto skaits un jaunākā vēstule" },
  ],
  options: [{ key: "count", label: "Cik vēstuļu rādīt", kind: "select", choices: choices(3, 5, 8), default: 5 }],
  Component: MailBlock,
};
