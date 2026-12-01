import { useMemo, useState, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { download, downloadAttachment } from "../../lib/api";
import { plural } from "../../lib/format";
import { Attachments, Rich } from "../../ui/Rich";
import { Empty, ErrorState, Loading } from "../../ui/States";
import type { FolderDef } from "./folders";
import { Avatar } from "./Avatar";
import { FAMILY_EKLASE, inlineRecipients, isSystem, longDate, person, rewriteBody, splitQuote } from "./format";
import { useMessage, useRecipients } from "./queries";
import type { Attachment } from "../../lib/types";
import type { MailMessage, MailStatus, Recipient } from "./types";
import s from "./Mail.module.css";

const STATUS: Partial<Record<MailStatus, string>> = { unread: "vēl nav izlasījis", read: "izlasījis", replied: "atbildējis", forwarded: "pārsūtījis" };

/** HTML body with E-klase links made to work here (see rewriteBody). */
function Body({ html, attachments }: { html: string; attachments: Attachment[] }) {
  const navigate = useNavigate();
  const fixed = useMemo(() => rewriteBody(html), [html]);
  const onClick = (e: MouseEvent) => {
    const a = (e.target as Element).closest("a");
    if (!a) return;
    const route = a.getAttribute("data-ek-route");
    const att = a.getAttribute("data-ek-attachment");
    const fin = a.getAttribute("data-ek-final");
    if (route) {
      e.preventDefault();
      navigate(route);
    } else if (att) {
      e.preventDefault();
      const name = attachments.find((x) => x.id === att)?.name ?? (a.textContent?.trim() || "pielikums");
      downloadAttachment({ id: att, name }).catch(() => window.open(a.href, "_blank", "noopener"));
    } else if (fin) {
      e.preventDefault();
      download("/evaluation-reports/final-evaluations", { parameters: fin }, "gala-vertejumi.pdf").catch(() => window.open(a.href, "_blank", "noopener"));
    }
  };
  // The click handler only intercepts links; keyboard activation of links fires click too.
  return <div onClick={onClick}>{fixed ? <Rich html={fixed} /> : null}</div>;
}

function Recipients({ m, folder }: { m: MailMessage; folder: FolderDef }) {
  const [all, setAll] = useState(false);
  const rd = m.recipientsData;
  const separate = useRecipients(m);
  if (rd?.hideRecipients) return null;
  let list: Recipient[] | null | undefined = inlineRecipients(m);
  if (rd?.loadRecipientsSeparately) {
    if (separate.isPending) return <p className={s.metaLine}><span className={s.metaKey}>Kam</span> <span className="muted">ielādē…</span></p>;
    list = separate.data; // null on 403: hidden by the school
  }
  if (!list?.length) return null;
  const showStatus = folder.slug === "sent" && list.length <= 5;
  const limit = 4;
  const visible = all || list.length <= limit + 1 ? list : list.slice(0, limit);
  return (
    <p className={s.metaLine}>
      <span className={s.metaKey}>Kam</span>{" "}
      <span>
        {visible.map((r, i) => (
          <span key={`${r.id}-${i}`}>
            {i > 0 && ", "}
            {person(r.name).name}
            {showStatus && r.status && STATUS[r.status] && <span className="muted"> ({STATUS[r.status]})</span>}
          </span>
        ))}
        {visible.length < list.length && (
          <>
            {" "}
            <button type="button" className={s.textBtn} onClick={() => setAll(true)} aria-label={`Rādīt visus ${list.length} adresātus`}>
              un vēl {list.length - visible.length}
            </button>
          </>
        )}
      </span>
    </p>
  );
}

export function MessageView({ id, folder, primary }: { id: number; folder: FolderDef; primary: boolean }) {
  const q = useMessage(id);
  if (q.isPending) return <Loading lines={7} />;
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const m = q.data;
  if (!m) return <Empty title="Vēstule nav atrasta." hint="Tā varētu būt dzēsta. Atgriezies vēstuļu sarakstā." />;

  const H = primary ? "h1" : "h2";
  const from = isSystem(m) ? { name: "E-klase", role: "sistēmas ziņojums" } : person(m.authorName);
  const { main, quoted } = splitQuote(m.body);
  const files = m.attachments ?? [];
  const canReply = !m.draft && !isSystem(m) && folder.slug !== "sent";

  return (
    <article className={s.article} aria-labelledby="msg-subject">
      <header className={s.head}>
        <H id="msg-subject" className={s.subject} tabIndex={-1}>
          {m.subject?.trim() || "Bez tēmas"}
        </H>
        <div className={s.meta}>
          {m.draft ? (
            <p className={s.metaLine}>
              <span className={s.draftNote}>Melnraksts</span>
            </p>
          ) : (
            <div className={s.fromRow}>
              <Avatar name={from.name || "?"} size="lg" />
              <p className={s.from}>
                <span className={s.fromName}>{from.name || "Nezināms sūtītājs"}</span>
                {from.role && <span className={s.fromRole}>{from.role}</span>}
              </p>
            </div>
          )}
          <Recipients m={m} folder={folder} />
          <p className={s.metaLine}>
            <time dateTime={m.timeCreated}>{longDate(m.timeCreated)}</time>
          </p>
        </div>
      </header>

      <div className={s.text}>
        {main.trim() ? <Body html={main} attachments={files} /> : <p className="muted">Vēstulē nav teksta.</p>}
      </div>

      {files.length > 0 && (
        <section className={s.files} aria-label="Pielikumi">
          <h3 className={s.filesTitle}>{plural(files.length, "pielikums", "pielikumi")}</h3>
          <Attachments items={files} />
        </section>
      )}

      {quoted && (
        <details className={s.quote}>
          <summary>Iepriekšējā sarakste</summary>
          <div className={s.quoteBody}>
            <Body html={quoted} attachments={files} />
          </div>
        </details>
      )}

      {(canReply || m.draft) && (
        <footer className={s.foot}>
          <a href={`${FAMILY_EKLASE}/mail`} target="_blank" rel="noopener noreferrer" className={s.quietLink}>
            {m.draft ? "Turpināt e-klase.lv" : "Atbildēt e-klase.lv"}
          </a>
        </footer>
      )}
    </article>
  );
}
