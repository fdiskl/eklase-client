// Mail API types (see docs/API.md §8). Shapes checked against live responses.
import type { Attachment } from "../../lib/types";

export type FolderType =
  | "standardType_fmft_inbox"
  | "standardType_fmft_unread"
  | "standardType_fmft_followUp"
  | "standardType_fmft_deleted"
  | "standardType_fmft_drafts"
  | "standardType_fmft_sent";

export type FolderActionType =
  | "type_mfa_delete"
  | "type_mfa_permanentDelete"
  | "type_mfa_markAsRead"
  | "type_mfa_markAllAsRead"
  | "type_mfa_refresh";

export type SearchType = "standardType_mfst_author" | "standardType_mfst_subject";

/** GET /mail/folders */
export interface MailFolder {
  type: FolderType;
  /** "Ienākošās", "Nelasītās", "Svarīgās", "Dzēstās", "Melnraksti", "Aizsūtītās" */
  name: string;
  actions: { type: FolderActionType; name: string }[];
  searchTypes: { type: SearchType; name: string }[];
}

export type MailStatus = "unread" | "read" | "replied" | "forwarded";
/** "compleated" is the API's spelling. */
export type FollowUpStatus = "none" | "marked" | "compleated";
export type MessageType = "mdt_new" | "mdt_reply" | "mdt_forward";

export interface Recipient {
  id: number;
  name: string;
  /** The recipient's read state. Shown on sent messages. */
  status?: MailStatus;
}

export interface RecipientsData {
  hideRecipients: boolean;
  /** When true (and not hidden), the list comes from GET /mail/messages/{id}/recipients. */
  loadRecipientsSeparately: boolean;
  recipients: Recipient[] | null;
}

/** A recipient as stored in a draft. `groupId` is missing for replies. */
export interface DraftRecipient {
  id: number;
  groupId?: number;
  name: string;
  description: string;
}

/** GET /mail/recipient-groups */
export interface RecipientGroup {
  id: number;
  name: string;
}

/** GET /mail/recipient-groups/{id}/members */
export interface GroupMember {
  id: number;
  lastName: string;
  firstName: string;
  description: string;
}

export interface Draft {
  previousMessageId?: number;
  messageType: MessageType;
  /** A JSON string: `[{id, name, groupId, description}]`. */
  recipients: string;
}

/**
 * GET /mail/messages?commaSeparatedIds= and GET /mail/messages/{id}.
 * Sent messages have no status/followUpStatus; drafts have no author or recipientsData.
 */
export interface MailMessage {
  id: number;
  subject: string | null;
  /** HTML. Replies include the quoted history after a line of underscores. */
  body: string | null;
  /** Zone-less local time. */
  timeCreated: string;
  /** "Bartulsons Toms (darbinieks)", "Kozinda Maksims (skolēns), 11.a", "Sistēmas ziņojums" */
  authorName?: string;
  /** 0 is a system message. */
  authorUserId: number;
  recipientsData?: RecipientsData;
  attachments: Attachment[] | null;
  status?: MailStatus;
  followUpStatus?: FollowUpStatus;
  isNew: boolean;
  draft?: Draft;
}
