import DOMPurify from "dompurify";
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
    <ul className={s.files}>
      {items.map((a) => (
        <li key={a.id}>
          <button type="button" className={s.file} onClick={() => downloadAttachment(a)}>
            <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 12.5l-8.5 8.5a5.5 5.5 0 01-7.8-7.8l9-9a3.7 3.7 0 015.2 5.2l-9 9a1.8 1.8 0 01-2.6-2.6l8.3-8.3" />
            </svg>
            <span className={s.fileName}>{a.name}</span>
            <span className={s.fileSize}>{fileSize(a.sizeInBytes)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
