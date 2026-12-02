// Writing mail: what the composer starts from, the payloads E-klase expects (as the official app sends them, see
// docs/API.md §8) and the local copy of unsaved text. Nothing here runs without the user asking for it.
import { ApiError, ekWrite } from "../../lib/api";
import type { Attachment } from "../../lib/types";
import { inlineRecipients } from "./format";
import type { FolderDef } from "./folders";
import type { DraftRecipient, MailMessage, MessageType, Recipient } from "./types";

/** The official editor's limit. */
export const MAX_BODY = 10_000;
export const MAX_FILE_MB = 30;
const EMPTY = "<p></p>";

/** Everything the composer needs to open. */
export interface ComposeSeed {
  messageType: MessageType;
  /** 0 for a new message. */
  previousMessageId: number;
  draftId: number | null;
  subject: string;
  recipients: DraftRecipient[];
  html: string;
  attachments: Attachment[];
  /** Text the user hasn't saved yet (restored from the local copy). */
  unsaved?: boolean;
}

export const newSeed = (): ComposeSeed => ({ messageType: "mdt_new", previousMessageId: 0, draftId: null, subject: "", recipients: [], html: EMPTY, attachments: [] });

/** Reply to the sender, or to the first recipient of a message you sent. There is no reply-all in E-klase. */
export function replySeed(m: MailMessage, folder: FolderDef, recipients: Recipient[]): ComposeSeed {
  const first = recipients[0];
  const to: DraftRecipient[] =
    folder.slug === "sent"
      ? first
        ? [{ id: first.id, name: first.name, description: "" }]
        : []
      : [{ id: m.authorUserId, name: m.authorName ?? "", description: "" }];
  return { ...newSeed(), messageType: "mdt_reply", previousMessageId: m.id, subject: `RE: ${m.subject ?? ""}`, recipients: to };
}

export const forwardSeed = (m: MailMessage): ComposeSeed => ({ ...newSeed(), messageType: "mdt_forward", previousMessageId: m.id, subject: `FWD: ${m.subject ?? ""}` });

export function draftSeed(m: MailMessage): ComposeSeed {
  const to = inlineRecipients(m) as (Recipient & { groupId?: string | number; description?: string })[];
  return {
    messageType: m.draft?.messageType ?? "mdt_new",
    previousMessageId: m.draft?.previousMessageId ?? 0,
    draftId: m.id,
    subject: m.subject ?? "",
    recipients: dedupe(
      to.map((r) => ({
        id: r.id,
        groupId: r.groupId && /^\d+$/.test(String(r.groupId)) ? Number(r.groupId) : undefined,
        name: r.name,
        description: r.description ?? "",
      })),
    ),
    html: m.body || EMPTY,
    attachments: m.attachments ?? [],
  };
}

/** One entry per person, even if they were in several groups. */
export function dedupe(list: DraftRecipient[]): DraftRecipient[] {
  const seen = new Set<string>();
  return list.filter((r) => !seen.has(String(r.id)) && seen.add(String(r.id)));
}

// ---- Plain text <-> HTML ----

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Blank lines separate paragraphs, single line breaks become <br>. */
export const textToHtml = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .split("\n\n")
    .map((p) => `<p>${escape(p).replace(/\n/g, "<br>")}</p>`)
    .join("");

const BLOCKS = new Set(["P", "DIV", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "TABLE", "TR"]);

/** Text of a draft for editing. Reverses `textToHtml` exactly; other markup is flattened. */
export function htmlToText(html: string): string {
  const blockText = (el: Node): string => {
    const parts: string[] = [];
    let line = "";
    const flush = () => {
      if (line.trim()) parts.push(line);
      line = "";
    };
    el.childNodes.forEach((n) => {
      if (n.nodeType === Node.TEXT_NODE) line += (n.nodeValue ?? "").replace(/\s*\n\s*/g, " ");
      else if (!(n instanceof Element)) return;
      else if (n.tagName === "BR") line += "\n";
      else if (BLOCKS.has(n.tagName)) {
        flush();
        const inner = blockText(n);
        // An empty paragraph is a deliberate blank line; empty containers aren't.
        if (inner || n.tagName === "P") parts.push(n.tagName === "LI" ? `• ${inner}` : inner);
      } else line += blockText(n);
    });
    if (!parts.length) return line;
    flush();
    return parts.join(el.nodeName === "UL" || el.nodeName === "OL" ? "\n" : "\n\n");
  };
  return blockText(new DOMParser().parseFromString(html, "text/html").body);
}

/** True if editing as plain text would lose something. */
export const hasFormatting = (html: string) =>
  !!new DOMParser().parseFromString(html, "text/html").body.querySelector(":not(p):not(br)");

// ---- Requests ----

export interface Letter {
  subject: string;
  body: string;
  previousMessageId: number;
  messageType: MessageType;
  recipients: DraftRecipient[];
  attachments: Attachment[];
}

/**
 * Save as a draft; returns the draft's id. A reply or forward is created with an empty body first, like the official
 * app does: E-klase may put the quoted history into the body it stores on creation, and the PUT replaces it with
 * the user's own text. The history itself is tied to the message by previousMessageId and never sent from here.
 */
export async function saveDraft(id: number | null, letter: Letter, onCreated: (id: number) => void): Promise<number> {
  if (id === null) {
    const fresh = letter.messageType === "mdt_new";
    const created = await ekWrite<{ id: number }>("POST", "/mail/messages", fresh ? letter : { ...letter, body: EMPTY });
    if (!created?.id) throw new ApiError(502, "Draft was created without an id");
    onCreated(created.id);
    if (fresh) return created.id;
    id = created.id;
  }
  await ekWrite("PUT", `/mail/messages/${id}`, letter);
  return id;
}

/** The attempt id lets the proxy drop a request the browser repeated on its own. */
export const sendDraft = (id: number, letter: Letter) =>
  ekWrite(
    "PUT",
    `/mail/messages/${id}/send`,
    { ...letter, recipients: letter.recipients.map((r) => ({ id: r.id, name: r.name })) },
    { "x-attempt-id": crypto.randomUUID() },
  );

// ---- Local copy of unsaved text (survives a reload, a crash or an expired session; this tab only) ----

const KEY = "ek.mail.compose";

export function loadBackup(user: string): ComposeSeed | null {
  try {
    const b = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { user: string; seed: ComposeSeed } | null;
    return b && b.user === user ? { ...b.seed, unsaved: true } : null;
  } catch {
    return null;
  }
}

export function storeBackup(user: string, seed: ComposeSeed | null) {
  try {
    if (seed) sessionStorage.setItem(KEY, JSON.stringify({ user, seed }));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: closing still asks */
  }
}
