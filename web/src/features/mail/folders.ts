import type { FolderType } from "./types";

/** URL slug (?f=) ↔ API folder type, with plainer Latvian labels than the API's. */
export const FOLDERS: { slug: string; type: FolderType; label: string; empty: string; hint?: string }[] = [
  { slug: "inbox", type: "standardType_fmft_inbox", label: "Iesūtne", empty: "Iesūtne ir tukša.", hint: "Skolotāju un klasesbiedru vēstules parādīsies šeit." },
  { slug: "unread", type: "standardType_fmft_unread", label: "Nelasītās", empty: "Nav nelasītu vēstuļu.", hint: "Visas vēstules ir izlasītas." },
  { slug: "important", type: "standardType_fmft_followUp", label: "Svarīgās", empty: "Nav svarīgu vēstuļu.", hint: "Vēstules kā svarīgas var atzīmēt e-klase.lv." },
  { slug: "sent", type: "standardType_fmft_sent", label: "Nosūtītās", empty: "Nav nosūtītu vēstuļu." },
  { slug: "drafts", type: "standardType_fmft_drafts", label: "Melnraksti", empty: "Nav melnrakstu." },
  { slug: "deleted", type: "standardType_fmft_deleted", label: "Dzēstās", empty: "Nav dzēstu vēstuļu." },
];

export type FolderDef = (typeof FOLDERS)[number];

export const folderBySlug = (slug: string | null): FolderDef => FOLDERS.find((f) => f.slug === slug) ?? FOLDERS[0];

/** Query string for a folder ("" for the inbox, so /mail stays clean). */
export const folderQs = (f: FolderDef) => (f.slug === "inbox" ? "" : `?f=${f.slug}`);
