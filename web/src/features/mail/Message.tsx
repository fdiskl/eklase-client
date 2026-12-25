// Reading one message: content, actions, and the two frames it appears in (desktop pane, phone modal).
import { Forward, PencilLine, Reply } from "lucide-react";
import { useMemo, useState, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { openAttachment, openFile } from "../../ui/FileViewer";
import { plural } from "../../lib/format";
import type { Attachment } from "../../lib/types";
import { cn } from "@/lib/utils";
import { Button } from "../../ui/Controls";
import { Modal } from "../../ui/Modal";
import { Attachments, Rich } from "../../ui/Rich";
import { Empty, ErrorState, Loading } from "../../ui/States";
import { Avatar } from "./Avatar";
import { draftSeed, forwardSeed, replySeed, type ComposeSeed } from "./letter";
import { intent } from "../../lib/intent";
import { loadCompose } from "./composeLoader";
import type { FolderDef } from "./folders";
import { inlineRecipients, isSystem, longDate, person, rewriteBody, sender, splitQuote, subjectOf } from "./format";
import { useMarkRead, useMessage, useRecipients } from "./queries";
import type { MailMessage, MailStatus, Recipient } from "./types";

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
      openAttachment({ id: att, name, sizeInBytes: attachments.find((x) => x.id === att)?.sizeInBytes });
    } else if (fin) {
      e.preventDefault();
      openFile({ path: "/evaluation-reports/final-evaluations", params: { parameters: fin }, name: "gala-vertejumi.pdf" });
    }
  };
  // The click handler only intercepts links; keyboard activation of links fires click too.
  return <div onClick={onClick}>{fixed ? <Rich html={fixed} /> : null}</div>;
}

/** Recipients of a message; null when the school hides them. */
function useKnownRecipients(m: MailMessage | undefined) {
  const separate = useRecipients(m);
  const rd = m?.recipientsData;
  if (!m || rd?.hideRecipients) return { list: null, pending: false };
  if (rd?.loadRecipientsSeparately) return { list: separate.data ?? null, pending: separate.isPending };
  return { list: inlineRecipients(m), pending: false };
}

function Recipients({ m, folder }: { m: MailMessage; folder: FolderDef }) {
  const [all, setAll] = useState(false);
  const { list, pending } = useKnownRecipients(m);
  if (pending) return <p className="text-sm text-muted-foreground">Kam: ielādē…</p>;
  if (!list?.length) return null;
  const showStatus = folder.slug === "sent" && list.length <= 5;
  const limit = 4;
  const visible = all || list.length <= limit + 1 ? list : list.slice(0, limit);
  return (
    <p className="text-sm wrap-anywhere text-muted-foreground">
      Kam:{" "}
      <span className="text-foreground">
        {visible.map((r: Recipient, i) => (
          <span key={`${r.id}-${i}`}>
            {i > 0 && ", "}
            {person(r.name).name}
            {showStatus && r.status && STATUS[r.status] && <span className="text-muted-foreground"> ({STATUS[r.status]})</span>}
          </span>
        ))}
        {visible.length < list.length && (
          <>
            {" "}
            <button type="button" className="-m-2 p-2 text-primary underline underline-offset-2" onClick={() => setAll(true)} aria-label={`Rādīt visus ${list.length} adresātus`}>
              un vēl {list.length - visible.length}
            </button>
          </>
        )}
      </span>
    </p>
  );
}

const summaryClass =
  "flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium text-muted-foreground before:size-[7px] before:-rotate-45 before:border-r-2 before:border-b-2 before:border-current before:content-[''] hover:text-foreground [[open]>&]:before:rotate-45 [&::-webkit-details-marker]:hidden";

/** The message a reply or forward refers to, shown under the composer. */
export function QuotedMessage({ m, className }: { m: MailMessage; className?: string }) {
  const { list } = useKnownRecipients(m);
  return (
    <details className={cn("border-t", className)}>
      <summary className={summaryClass}>Sākotnējā vēstule</summary>
      <div className="border-l-2 pl-4 text-sm text-muted-foreground">
        <p>No: {sender(m).name}</p>
        <p>Kad: {longDate(m.timeCreated)}</p>
        {!!list?.length && <p>Kam: {list.map((r) => person(r.name).name).join(", ")}</p>}
        <p className="mb-3">Tēma: {subjectOf(m)}</p>
        <Body html={m.body ?? ""} attachments={m.attachments ?? []} />
      </div>
    </details>
  );
}

function Content({ m, folder }: { m: MailMessage; folder: FolderDef }) {
  const from = sender(m);
  const { main, quoted } = splitQuote(m.body);
  const files = m.attachments ?? [];
  return (
    <>
      <div className="grid gap-2">
        {m.draft ? (
          <p className="text-sm font-medium">Melnraksts</p>
        ) : (
          <div className="flex items-center gap-3">
            <Avatar name={from.name || "?"} className="size-11 text-base" />
            <div className="min-w-0">
              <p className="font-semibold">{from.name || "Nezināms sūtītājs"}</p>
              {from.role && <p className="text-sm text-muted-foreground">{from.role}</p>}
            </div>
          </div>
        )}
        <Recipients m={m} folder={folder} />
        <time dateTime={m.timeCreated} className="text-sm text-muted-foreground">
          {longDate(m.timeCreated)}
        </time>
      </div>

      <div className="mt-6 leading-relaxed">{main.trim() ? <Body html={main} attachments={files} /> : <p className="text-muted-foreground">Vēstulē nav teksta.</p>}</div>

      {files.length > 0 && (
        <section aria-label="Pielikumi" className="mt-6 border-t pt-4 [&_button]:min-h-11">
          <h3 className="text-sm font-medium text-muted-foreground">{plural(files.length, "pielikums", "pielikumi")}</h3>
          <Attachments items={files} />
        </section>
      )}

      {quoted && (
        <details className="mt-6 border-t">
          <summary className={summaryClass}>Iepriekšējā sarakste</summary>
          <div className="border-l-2 pl-4 text-sm text-muted-foreground">
            <Body html={quoted} attachments={files} />
          </div>
        </details>
      )}
    </>
  );
}

interface FrameProps {
  id: number;
  folder: FolderDef;
  onCompose: (seed: ComposeSeed) => void;
}

/** Reply and forward, where the official app offers them too (not in Deleted; system messages can't be answered). */
function Actions({ m, folder, onCompose }: Omit<FrameProps, "id"> & { m: MailMessage }) {
  const { list, pending } = useKnownRecipients(folder.slug === "sent" ? m : undefined);
  const touch = "pointer-coarse:h-11";
  if (m.draft)
    return (
      <Button variant="primary" className={touch} {...intent(() => { void loadCompose(); })} onClick={() => onCompose(draftSeed(m))}>
        <PencilLine aria-hidden /> Turpināt rakstīt
      </Button>
    );
  if (folder.slug === "deleted") return null;
  const canReply = folder.slug === "sent" ? pending || !!list?.length : !isSystem(m);
  return (
    <>
      {canReply && (
        <Button className={touch} disabled={pending} {...intent(() => { void loadCompose(); })} onClick={() => onCompose(replySeed(m, folder, list ?? []))}>
          <Reply aria-hidden /> Atbildēt
        </Button>
      )}
      <Button className={touch} {...intent(() => { void loadCompose(); })} onClick={() => onCompose(forwardSeed(m))}>
        <Forward aria-hidden /> Pārsūtīt
      </Button>
    </>
  );
}

const hasActions = (m: MailMessage, folder: FolderDef) => m.draft || folder.slug !== "deleted";

const NotFound = () => <Empty title="Vēstule nav atrasta." hint="Tā varētu būt dzēsta." />;

/** Desktop: right-hand pane. */
export function ReaderPane({ id, folder, onCompose }: FrameProps) {
  const q = useMessage(id);
  useMarkRead(q.data, folder.type);
  if (q.isPending) return <Loading lines={7} />;
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <NotFound />;
  return (
    // About 75 characters a line.
    <article aria-labelledby="msg-subject" className="max-w-[60ch]">
      {hasActions(q.data, folder) && (
        // Pinned, so a long letter can be answered from anywhere in it.
        <div className="sticky top-0 z-10 flex flex-wrap gap-2 border-b bg-background pt-0.5 pb-3">
          <Actions m={q.data} folder={folder} onCompose={onCompose} />
        </div>
      )}
      <h2 id="msg-subject" className="mt-4 mb-5 text-[length:var(--t-lg)] leading-snug font-semibold tracking-tight wrap-anywhere">
        {subjectOf(q.data)}
      </h2>
      <Content m={q.data} folder={folder} />
    </article>
  );
}

/** Phone and narrow windows: a modal over the list. */
export function ReaderModal({ id, folder, onCompose, onClose }: FrameProps & { onClose: () => void }) {
  const q = useMessage(id);
  const m = q.data;
  useMarkRead(m, folder.type);
  const actions = m && hasActions(m, folder);
  return (
    <Modal open onClose={onClose} title={<span className="wrap-anywhere">{m ? subjectOf(m) : "Vēstule"}</span>} footer={actions ? <Actions m={m} folder={folder} onCompose={onCompose} /> : undefined} className="max-sm:max-h-[94dvh]">
      {q.isPending ? <Loading lines={7} /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : m ? <Content m={m} folder={folder} /> : <NotFound />}
    </Modal>
  );
}
