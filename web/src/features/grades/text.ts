import { stripHtml } from "../../lib/format";

/** Plain text from lesson-topic HTML, keeping a space between paragraphs ("<p>ST</p><p>SR</p>" -> "ST SR"). */
export const plainText = (html: string | null | undefined) =>
  stripHtml(html?.replace(/<\/(p|div|li|h\d)>|<br\s*\/?>/gi, (m) => `${m} `));
