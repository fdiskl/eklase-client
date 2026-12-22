import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { said } from "../../lib/children";
import { ek } from "../../lib/api";
import { dayMonth, time } from "../../lib/format";
import type { RichText } from "../../lib/types";
import { Rich } from "../../ui/Rich";
import { ErrorState, Loading } from "../../ui/States";
import type { HomeTask } from "./types";

/** GET /home-tasks/{id}. No task with answers was available to check the messages against, so every field is optional. */
interface HomeTaskDetail {
  messageThread?: { messages?: { value?: RichText | null; authorName?: string | null; timeCreated?: string | null }[] | null } | null;
}

/** The answers to a homework that takes them. Read only: handing one in happens in E-klase itself. */
export function Answers({ h }: { h: HomeTask }) {
  const q = useQuery({ queryKey: ["home-task", h.id], queryFn: () => ek<HomeTaskDetail | null>(`/home-tasks/${h.id}`), staleTime: 60_000 });
  const messages = (q.data?.messageThread?.messages ?? []).filter((m) => m.value?.text || m.value?.attachments?.length);
  return (
    <div className="mt-2 grid gap-3 rounded-lg bg-muted px-4 py-3">
      {q.isPending ? (
        <Loading lines={2} />
      ) : q.isError ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : (
        messages.length > 0 && (
          <ul className="grid gap-3" aria-label="Atbildes">
            {messages.map((m, i) => (
              <li key={i}>
                <Rich html={m.value?.text} attachments={m.value?.attachments} />
                {(m.authorName || m.timeCreated) && <p className="text-sm text-muted-foreground">{[m.authorName, m.timeCreated && `${dayMonth(m.timeCreated)}, ${time(m.timeCreated)}`].filter(Boolean).join(", ")}</p>}
              </li>
            ))}
          </ul>
        )
      )}
      <p className="text-sm text-muted-foreground">
        {h.hasStudentAnswer ? "Atbilde ir iesniegta. " : said("Skolotājs gaida atbildi. ", "Skolotājs gaida bērna atbildi. To var iesniegt tikai no bērna konta. ")}
        <a href="https://family.e-klase.lv/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
          {h.hasStudentAnswer ? "Atvērt E-klasē" : said("Iesniegt E-klasē", "Atvērt E-klasē")}
          <ExternalLink aria-hidden size={14} />
        </a>
      </p>
    </div>
  );
}
