import DOMPurify from "dompurify";
import { Paperclip } from "lucide-react";
import { useMemo } from "react";
import { downloadAttachment } from "../lib/api";
import { fileSize } from "../lib/format";
import type { Attachment } from "../lib/types";
import s from "./Rich.module.css";

/** Render API HTML (lesson topics, homework, mail) safely, plus its attachments. */
export function Rich({ html, attachments, className }: { html?: string | null; attachments?: Attachment[] | null; className?: string }) {
  const clean = useMemo(() => {
    if (!html) return "";
    const out = DOMPurify.sanitize(html, { USE_PROFILES: { html: true }, FORBID_TAGS: ["style"], FORBID_ATTR: ["style"] });
    // Open links in a new tab.
    return out.replace(/<a /g, '<a target="_blank" rel="noopener noreferrer" ');
  }, [html]);
  return (
    <div className={className}>
      {clean && <div className={s.rich} dangerouslySetInnerHTML={{ __html: clean }} />}
      {!!attachments?.length && <Attachments items={attachments} />}
    </div>
  );
}

export function Attachments({ items }: { items: Attachment[] }) {
  return (
    <ul className="mt-2 flex list-none flex-wrap gap-2 p-0">
      {items.map((a) => (
        <li key={a.id}>
          <button type="button" className="inline-flex max-w-full items-center gap-2 rounded-md border border-input bg-card px-2.5 py-1.5 text-sm hover:bg-accent pointer-coarse:min-h-11" onClick={() => downloadAttachment(a)}>
            <Paperclip aria-hidden size={14} className="shrink-0 text-muted-foreground" />
            <span className="max-w-[28ch] truncate">{a.name}</span>
            <span className="shrink-0 text-muted-foreground">{fileSize(a.sizeInBytes)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
