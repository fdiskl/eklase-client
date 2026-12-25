import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, LoaderCircle, Paperclip, RotateCw, Send, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useBlocker, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Progress } from "@/components/ui/progress";
import { ApiError, AuthError, ek, isUncertain } from "../../lib/api";
import { fileSize } from "../../lib/format";
import { useUser } from "../../lib/queries";
import { cn } from "@/lib/utils";
import { Button } from "../../ui/Controls";
import { Modal } from "../../ui/Modal";
import { Editor, type EditorHandle } from "./Editor";
import { htmlToText, MAX_BODY, saveDraft, sendDraft, storeBackup, type ComposeSeed, type Letter } from "./letter";
import { QuotedMessage } from "./Message";
import { useMessage } from "./queries";
import type { MailMessage } from "./types";
import { RecipientPicker } from "./RecipientPicker";
import { useUploads } from "./useUploads";

const TITLE = { mdt_new: "Jauna vēstule", mdt_reply: "Atbilde", mdt_forward: "Pārsūtīt vēstuli" } as const;

function reason(e: unknown): string {
  if (e instanceof AuthError) return "Sesija ir beigusies. Pārlādē lapu un pieslēdzies; teksts šajā cilnē saglabāsies.";
  if (e instanceof ApiError && e.status === 403) return "E-klase to neatļauj.";
  if (e instanceof ApiError && e.status < 500) return "E-klase vēstuli nepieņēma.";
  if (e instanceof ApiError) return "E-klases serveris neatbild.";
  return "Nav savienojuma ar E-klasi.";
}

/** What went wrong, and where. `unclear`: the send request was made but its outcome is unknown. */
type Problem = { kind: "save" | "send" | "unclear" | "repeat"; text: string };

/** `htmlFor` only for a real input: a label would replace the recipient button's own name. */
function Field({ label, htmlFor, error, errorId, children }: { label: string; htmlFor?: string; error?: string; errorId: string; children: ReactNode }) {
  const Label = htmlFor ? "label" : "span";
  return (
    <div className="border-b py-1.5 focus-within:border-ring">
      <div className="flex items-start gap-3">
        <Label htmlFor={htmlFor} className="flex h-9 w-14 shrink-0 items-center text-sm text-muted-foreground pointer-coarse:h-11">
          {label}
        </Label>
        {children}
      </div>
      {error && (
        <p id={errorId} className="pb-1 pl-17 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function Compose({ seed, onClose }: { seed: ComposeSeed; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const user = useUser().data?.userPublicId ?? "";

  const [recipients, setRecipients] = useState(seed.recipients);
  const [subject, setSubject] = useState(seed.subject);
  const [html, setHtml] = useState(seed.html);
  const [text, setText] = useState(() => htmlToText(seed.html));
  const uploads = useUploads(seed.attachments);
  const [checked, setChecked] = useState(false); // "Nosūtīt" was pressed: show what's missing
  const [busy, setBusy] = useState<"save" | "send" | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [asking, setAsking] = useState(false);
  const lock = useRef(false); // synchronous, so a double click can't start two requests
  const done = useRef(false);
  const draftId = useRef(seed.draftId);
  const fileInput = useRef<HTMLInputElement>(null);
  const subjectInput = useRef<HTMLInputElement>(null);
  const bodyInput = useRef<EditorHandle>(null);

  const letter: Letter = {
    subject,
    body: html,
    previousMessageId: seed.previousMessageId,
    messageType: seed.messageType,
    recipients,
    attachments: uploads.ready,
  };
  const snapshot = JSON.stringify(letter);
  const [saved, setSaved] = useState(seed.unsaved ? "" : snapshot);
  const dirty = snapshot !== saved || uploads.uploading;

  const source = useMessage(seed.messageType === "mdt_new" ? null : seed.previousMessageId || null);
  const tooLong = text.length > MAX_BODY;
  const missing = {
    to: recipients.length === 0 ? "Norādi vismaz vienu adresātu." : undefined,
    subject: subject.trim() ? undefined : "Ieraksti tēmu.",
    body: !text.trim() ? "Ieraksti vēstules tekstu." : tooLong ? `Vēstulē var būt ne vairāk kā ${MAX_BODY.toLocaleString("lv-LV")} rakstzīmju.` : undefined,
  };

  // ---- Never lose text ----

  useEffect(() => {
    if (!done.current) storeBackup(user, dirty ? { ...seed, draftId: draftId.current, subject, recipients, html: letter.body, attachments: uploads.ready } : null);
  }, [snapshot, dirty]);

  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);

  const blocker = useBlocker(() => !done.current && (dirty || lock.current));
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (lock.current) blocker.reset(); // wait for the request
    else setAsking(true);
  }, [blocker.state]);

  const close = () => {
    done.current = true;
    storeBackup(user, null);
    setAsking(false);
    if (blocker.state === "blocked") blocker.proceed();
    onClose();
  };
  const requestClose = () => {
    if (lock.current) return;
    if (dirty) setAsking(true);
    else close();
  };
  const stay = () => {
    setAsking(false);
    if (blocker.state === "blocked") blocker.reset();
  };

  // ---- Saving and sending ----

  const refreshFolders = () => {
    for (const k of ["ids", "list", "message"]) void qc.invalidateQueries({ queryKey: ["mail", k] });
  };

  /** Show the sent letter at once: out of Melnraksti, on top of Nosūtītās. Then reload both from E-klase, again a
   * moment later in case it was still moving the message. */
  const afterSend = (id: number) => {
    qc.setQueryData<number[]>(["mail", "ids", "standardType_fmft_drafts"], (l) => l?.filter((x) => x !== id));
    qc.setQueryData<number[]>(["mail", "ids", "standardType_fmft_sent"], (l) => (l && !l.includes(id) ? [id, ...l] : l));
    qc.removeQueries({ queryKey: ["mail", "message", id] });
    refreshFolders();
    setTimeout(refreshFolders, 2500);
  };

  /** After an unclear answer to the send request: a draft that went out no longer carries `draft`. */
  const wasSent = async (id: number) => {
    await new Promise((r) => setTimeout(r, 1500));
    try {
      const m = await ek<MailMessage | null>(`/mail/messages/${id}`);
      return !!m && !m.draft && !!(m.recipientsData || m.authorName);
    } catch {
      return false;
    }
  };

  const store = async () => {
    const id = await saveDraft(draftId.current, letter, (created) => (draftId.current = created));
    setSaved(snapshot);
    return id;
  };

  const save = async (thenClose: boolean) => {
    if (lock.current || uploads.uploading) return;
    lock.current = true;
    setBusy("save");
    setProblem(null);
    setAsking(false);
    try {
      await store();
      toast.success("Melnraksts saglabāts");
      refreshFolders();
      lock.current = false;
      if (thenClose) close();
    } catch (e) {
      stay();
      setProblem({ kind: "save", text: `Melnraksts netika saglabāts. ${reason(e)} Teksts joprojām ir šeit.` });
    } finally {
      lock.current = false;
      setBusy(null);
    }
  };

  const send = async () => {
    if (lock.current) return;
    setChecked(true);
    if (uploads.uploading || uploads.failed) return;
    if (missing.to) return document.getElementById("mail-to")?.focus();
    if (missing.subject) return subjectInput.current?.focus();
    if (missing.body) return bodyInput.current?.focus();
    lock.current = true;
    const repeat = problem?.kind === "unclear" || problem?.kind === "repeat";
    setBusy("send");
    setProblem(null);
    let sending = false;
    try {
      // E-klase sends a stored draft, so store the latest version first (always, like the official app: create, PUT,
      // then send). If sending fails, it stays in Melnraksti.
      const id = await store();
      sending = true;
      try {
        await sendDraft(id, letter);
      } catch (e) {
        // E-klase has been seen answering 500 to a send it carried out: look before calling it a failure.
        if (!(isUncertain(e) && (await wasSent(id)))) throw e;
      }
      done.current = true;
      toast.success("Vēstule nosūtīta");
      afterSend(id);
      lock.current = false;
      close();
    } catch (e) {
      if (repeat && e instanceof ApiError && e.status < 500)
        setProblem({ kind: "repeat", text: "E-klase otro mēģinājumu nepieņēma. Iespējams, vēstule jau ir nosūtīta. Pārbaudi mapi Nosūtītās." });
      else if (sending && isUncertain(e))
        setProblem({ kind: "unclear", text: "Nav skaidrs, vai vēstule tika nosūtīta, jo E-klase neapstiprināja saņemšanu. Pirms sūti vēlreiz, pārbaudi mapi Nosūtītās. Ja vēstules tur nav, tā ir Melnrakstos." });
      else setProblem({ kind: "send", text: `Vēstule netika nosūtīta. ${reason(e)}${sending ? " Teksts saglabāts Melnrakstos." : " Teksts joprojām ir šeit."}` });
      refreshFolders();
    } finally {
      lock.current = false;
      setBusy(null);
    }
  };

  const unclear = problem?.kind === "unclear" || problem?.kind === "repeat";

  return (
    <>
      <Modal
        open
        onClose={requestClose}
        size="lg"
        title={seed.draftId !== null && seed.messageType === "mdt_new" ? "Melnraksts" : TITLE[seed.messageType]}
        className="max-sm:h-[94dvh] max-sm:max-h-[94dvh]"
        footer={
          <>
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                uploads.add(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
            <Button onClick={() => fileInput.current?.click()} disabled={!!busy} className="mr-auto max-sm:px-3 pointer-coarse:h-11" aria-label="Pievienot failus">
              <Paperclip aria-hidden />
              <span className="max-sm:hidden">Pievienot failus</span>
            </Button>
            <Button onClick={() => save(false)} disabled={!!busy || uploads.uploading || !dirty} className="max-sm:px-3 disabled:border-transparent disabled:bg-muted dark:disabled:bg-muted pointer-coarse:h-11">
              {busy === "save" ? (
                "Saglabā…"
              ) : (
                <span>
                  Saglabāt<span className="max-[359px]:hidden"> melnrakstu</span>
                </span>
              )}
            </Button>
            <Button variant="primary" onClick={send} disabled={!!busy || uploads.uploading} className="max-sm:px-4 pointer-coarse:h-11">
              {busy === "send" ? <LoaderCircle aria-hidden className="animate-spin" /> : <Send aria-hidden />}
              {busy === "send" ? "Sūta…" : unclear ? "Sūtīt vēlreiz" : "Nosūtīt"}
            </Button>
          </>
        }
      >
        <div className="flex min-h-full flex-col">
          {problem && (
            <div role="alert" className="mb-4 flex gap-3 rounded-lg bg-destructive/8 p-3 text-sm">
              <CircleAlert aria-hidden size={18} className="mt-px shrink-0 text-destructive" />
              <div>
                <p>{problem.text}</p>
                {unclear && (
                  <button
                    type="button"
                    className="mt-1 font-medium text-primary underline underline-offset-2 pointer-coarse:py-2"
                    onClick={() => {
                      close();
                      navigate("/mail?f=sent");
                    }}
                  >
                    Atvērt mapi Nosūtītās
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Fills the sheet, so a tap anywhere under the text lands in the editor. */}
          <div className="-mt-3 flex flex-1 flex-col">
            <Field label="Kam" error={checked ? missing.to : undefined} errorId="mail-to-error">
              <RecipientPicker value={recipients} onChange={setRecipients} invalid={checked && !!missing.to} disabled={!!busy} />
            </Field>
            <Field label="Tēma" htmlFor="mail-subject" error={checked ? missing.subject : undefined} errorId="mail-subject-error">
              <input
                id="mail-subject"
                ref={subjectInput}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                disabled={!!busy}
                aria-invalid={checked && !!missing.subject}
                aria-describedby={checked && missing.subject ? "mail-subject-error" : undefined}
                className="min-h-9 min-w-0 flex-1 bg-transparent font-medium outline-none pointer-coarse:min-h-11"
              />
            </Field>
            <Editor
              ref={bodyInput}
              html={html}
              onChange={(h, t) => {
                setHtml(h);
                setText(t);
              }}
              onFiles={uploads.add}
              disabled={!!busy}
              invalid={checked && !!missing.body}
              describedBy="mail-body-note"
            />
            <div id="mail-body-note" className="text-sm">
              {((checked && missing.body) || tooLong) && <p className="text-destructive">{missing.body}</p>}
              {text.length > MAX_BODY - 1000 && (
                <p className="text-muted-foreground tabular-nums">
                  {text.length} no {MAX_BODY} rakstzīmēm
                </p>
              )}
            </div>
          </div>

          {uploads.items.length > 0 && (
            <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-1" aria-label="Pielikumi">
              {uploads.items.map((f) => (
                <li key={f.key} className="rounded-lg bg-muted py-1 pr-1 pl-3">
                  <div className="flex items-center gap-2 text-sm">
                    <Paperclip aria-hidden size={14} className="shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{f.name}</span>
                      {f.error && (
                        <span className="block text-destructive" role="alert">
                          {f.error}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">{f.progress !== undefined ? `${Math.round(f.progress * 100)}%` : fileSize(f.sizeInBytes)}</span>
                    {f.canRetry && (
                      <button type="button" className="grid size-9 shrink-0 place-items-center rounded-md hover:bg-accent pointer-coarse:size-11" aria-label={`Mēģināt vēlreiz: ${f.name}`} onClick={() => uploads.retry(f.key)}>
                        <RotateCw aria-hidden size={15} />
                      </button>
                    )}
                    <button type="button" disabled={!!busy} className="grid size-9 shrink-0 place-items-center rounded-md hover:bg-accent pointer-coarse:size-11" aria-label={`Noņemt: ${f.name}`} onClick={() => uploads.remove(f.key)}>
                      <X aria-hidden size={15} />
                    </button>
                  </div>
                  {f.progress !== undefined && <Progress value={f.progress * 100} className="mb-1.5 h-1" aria-label={`Augšupielādē: ${f.name}`} />}
                </li>
              ))}
            </ul>
          )}
          {checked && uploads.failed && <p className="mt-2 text-sm text-destructive">Noņem failus, kurus neizdevās pievienot, vai mēģini vēlreiz.</p>}

          {seed.messageType === "mdt_forward" && !!source.data?.attachments?.length && (
            <p className="mt-4 text-sm text-muted-foreground">E-klase sākotnējās vēstules pielikumus var nepārsūtīt. Ja tie vajadzīgi, pievieno tos šeit.</p>
          )}
          {source.data && <QuotedMessage m={source.data} className={cn("mt-6", uploads.items.length > 0 && "mt-4")} />}
        </div>
      </Modal>

      <AlertDialog open={asking} onOpenChange={(o) => !o && stay()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Vai saglabāt melnrakstu?</AlertDialogTitle>
            <AlertDialogDescription>
              {uploads.uploading ? "Fails vēl tiek augšupielādēts. Pagaidi, lai to saglabātu kopā ar vēstuli." : "Vēstulē ir nesaglabātas izmaiņas. Melnraksts glabāsies E-klases mapē Melnraksti."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button onClick={close} className="text-destructive sm:mr-auto">
              Nesaglabāt
            </Button>
            <Button onClick={stay}>Turpināt rakstīt</Button>
            <Button variant="primary" onClick={() => save(true)} disabled={uploads.uploading}>
              Saglabāt
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
