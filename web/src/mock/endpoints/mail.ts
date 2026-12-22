// /mail/folders, /mail/message-ids, /mail/messages (+ writes, kept in memory), /mail/messages/{id}/recipients,
// /mail/recipient-groups, /mail/recipient-groups/{id}/members
import type { Ctx } from "../model/profiles";
import { attachment, LONG_URL, LONG_WORD } from "../model/text";
import { hash, rng } from "../rand";
import { role } from "../role";
import { ErrRes, type Req, type Route } from "../router";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Msg = Record<string, any>;

const FOLDERS = [
  ["standardType_fmft_inbox", "Ienākošās"], ["standardType_fmft_unread", "Nelasītās"], ["standardType_fmft_followUp", "Svarīgās"],
  ["standardType_fmft_deleted", "Dzēstās"], ["standardType_fmft_drafts", "Melnraksti"], ["standardType_fmft_sent", "Aizsūtītās"],
] as const;

const AUTHORS = [
  { id: 7000101, name: "Liepiņa Zane (darbinieks)" }, { id: 7000102, name: "Kalējs Imants (darbinieks)" }, { id: 7000103, name: "Priede Vilnis (darbinieks), klases audzinātājs" },
  { id: 7000104, name: "Skolas administrācija (darbinieks)" }, { id: 7000105, name: "Dzene Inese (darbinieks)" }, { id: 7000106, name: "Kalniņš Roberts (skolēns), 10.b" },
  { id: 7000107, name: "Āboliņa Gundega (darbinieks)" }, { id: 7000108, name: "Bibliotēkas vadītāja Cīrule Laima (darbinieks)" },
  { id: 0, name: "Sistēmas ziņojums" },
];

const SUBJECTS = [
  "Informācija par vecāku sapulci", "Ekskursija uz Rīgas Motormuzeju", "Mājasdarbu iesniegšana", "Atgādinājums par parādiem bibliotēkā", "Jautājums par kontroldarbu",
  "Re: Jautājums par kontroldarbu", "Fw: Ziemas brīvlaika grafiks", "Konsultācijas eksāmenu sagatavošanai",
  "Ļoti svarīgs paziņojums par izmaiņām mācību stundu sarakstā, ēdināšanas kārtībā un skolas autobusa kustības grafikā no nākamās nedēļas līdz semestra beigām",
  "Pieteikšanās sporta sacensībām", "Atzīmju izraksts", "Vecāku atsauksmes anketa",
  `Saite uz materiāliem: ${LONG_URL}`,
];

const PARAS = [
  "Labdien! Informēju, ka nākamnedēļ notiks vecāku sapulce, kurā tiks pārrunāti semestra rezultāti, plānotie pārbaudes darbi un ekskursiju grafiks. Lūdzu apstiprināt savu dalību līdz ceturtdienai.",
  "Lūdzu ņemt vērā, ka izmaiņas stundu sarakstā stājas spēkā jau no pirmdienas. Atjauninātais saraksts ir pievienots šai vēstulei; ja ir neskaidrības, sazinieties ar klases audzinātāju.",
  "Paldies par ātro atbildi! Es pārbaudīju darbu vēlreiz un secināju, ka vienā no uzdevumiem bija pareizs risinājums, tāpēc atzīme tiks labota. Atvainojos par neērtībām.",
  `Papildu informācija pieejama tīmekļa vietnē: <a href="${LONG_URL}">${LONG_URL}</a>. Garš vārds testam: ${LONG_WORD}.`,
];

function body(r: ReturnType<typeof rng>, size: "s" | "m" | "l"): string {
  const p = (n: number) => Array.from({ length: n }, () => `<p>${r.pick(PARAS)}</p>`).join("");
  if (size === "s") return `<p>${r.pick(PARAS)}</p>`;
  if (size === "m") return `${p(2)}<ul><li>Pirmais punkts</li><li>Otrais punkts ar garāku aprakstu, kas var aizņemt vairākas rindas šaurā ekrānā</li></ul>`;
  return `${p(4)}<ol><li>Atnākt laikā.</li><li>Paņemt līdzi dokumentus.</li><li>Parakstīt piekrišanu.</li></ol>${p(5)}<table border="1"><tbody><tr><th>Datums</th><th>Pasākums</th><th>Vieta</th></tr><tr><td>Pirmdiena</td><td>Sapulce</td><td>Aktu zāle, 2. stāvs, ieeja no pagalma</td></tr></tbody></table><p>Ar cieņu,<br>Skolas administrācija</p>${p(3)}`;
}

function quote(m: Msg) {
  return `<br><br>________________________________<br><b>No:</b> ${m.authorName}<br><b>Sūtīts:</b> ${m.timeCreated}<br><b>Tēma:</b> ${m.subject}<br><br>${m.body}`;
}

interface Store {
  messages: Map<number, Msg>;
  folder: Map<number, "inbox" | "sent" | "deleted" | "drafts">;
  nextId: number;
}
/** Zone-less local timestamp, like the API sends. */
const local = (ms: number) => new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 23);
const stores = new Map<string, Store>();
/** How a letter names this user: a parent goes by the child's name. */
const me = (ctx: Ctx) => `${ctx.profile.lastName} ${ctx.profile.firstName} (${role() === "parent" ? "tēvs" : "skolēns"})`;
const myId = (ctx: Ctx) => (role() === "parent" ? Number(ctx.profile.profileId) : 7_100_000);

function storeFor(ctx: Ctx): Store {
  const hit = stores.get(ctx.profile.profileId);
  if (hit) return hit;
  const block = ctx.idBlock * 10_000_000;
  const r = rng("mail", ctx.profile.profileId);
  const s: Store = { messages: new Map(), folder: new Map(), nextId: 190_100_000 + block };
  const now = new Date();
  const add = (m: Msg, f: Store["folder"] extends Map<number, infer F> ? F : never) => {
    s.messages.set(m.id, m);
    s.folder.set(m.id, f);
  };
  let t = now.getTime() - 3_600_000;
  const { count, unreadRate = 0.12 } = ctx.profile.inbox ?? { count: 64 };
  for (let i = 0; i < count; i++) {
    t -= r.int(1, 36) * 3_600_000 * (i < 6 ? 1 : 2);
    const a = r.pick(AUTHORS);
    const size = r.pick(["s", "s", "m", "m", "l"] as const);
    const subject = i === 3 ? SUBJECTS[8] : r.pick(SUBJECTS);
    const id = 190_000_000 + block + (count - i) * 37;
    let b = body(r, size);
    if (subject.startsWith("Re:")) b += quote({ authorName: "Kalējs Imants (darbinieks)", timeCreated: "pirms nedēļas", subject: subject.replace("Re: ", ""), body: body(r, "s") });
    const status = i < 5 || r.chance(unreadRate) ? "unread" : r.chance(0.1) ? "replied" : r.chance(0.05) ? "forwarded" : "read";
    add({
      id, subject, body: b, timeCreated: local(t),
      authorName: a.name, authorUserId: a.id,
      recipientsData: { hideRecipients: a.id === 0 || r.chance(0.2), loadRecipientsSeparately: true, recipients: [] },
      attachments: r.chance(0.28) ? Array.from({ length: r.int(1, 4) }, (_, k) => attachment(r, hash(id, k))) : [],
      status, followUpStatus: i % 17 === 4 ? "marked" : i % 23 === 7 ? "compleated" : "none", isNew: status === "unread",
    }, i % 19 === 11 ? "deleted" : "inbox");
  }
  for (let i = 0; i < 24; i++) {
    t = now.getTime() - (i + 1) * 31 * 3_600_000;
    const id = 189_000_000 + block + (24 - i) * 29;
    const rec = r.shuffle(AUTHORS.slice(0, 8)).slice(0, r.int(1, 4)).map((x) => ({ id: x.id, name: x.name, status: r.pick(["read", "unread", "read"] as const) }));
    add({
      id, subject: i === 2 ? SUBJECTS[8] : r.pick(["Re: " + SUBJECTS[0], "Jautājums", "Slimības lapa", "Paldies!", "Mājasdarbs"]), body: body(r, r.pick(["s", "m"] as const)),
      timeCreated: local(t), authorName: `${me(ctx)}, ${ctx.profile.className}`, authorUserId: myId(ctx),
      recipientsData: { hideRecipients: false, loadRecipientsSeparately: false, recipients: rec }, attachments: r.chance(0.2) ? [attachment(r, hash(id))] : [], isNew: false,
    }, "sent");
  }
  for (let i = 0; i < 2; i++) {
    const id = 191_000_000 + block + i;
    add({
      id, subject: i ? null : "Melnraksts: jautājums skolotājai", body: i ? "" : "<p>Labdien! Es gribēju pajautāt par</p>", timeCreated: local(now.getTime() - (i + 1) * 7_200_000),
      authorUserId: myId(ctx), attachments: [], isNew: false,
      draft: { messageType: "mdt_new", recipients: JSON.stringify([{ id: AUTHORS[0].id, name: AUTHORS[0].name, groupId: 1, description: "Skolotājs" }]) },
    }, "drafts");
  }
  stores.set(ctx.profile.profileId, s);
  return s;
}

const inFolder = (s: Store, f: string) => [...s.messages.values()].filter((m) => s.folder.get(m.id) === f).sort((a, b) => b.id - a.id);

/** Unread letters in the inbox, for the notification counts. */
export const unreadCount = (ctx: Ctx) => ids(storeFor(ctx), "standardType_fmft_unread").length;

function ids(s: Store, type: string): number[] {
  switch (type) {
    case "standardType_fmft_inbox": return inFolder(s, "inbox").map((m) => m.id);
    case "standardType_fmft_unread": return inFolder(s, "inbox").filter((m) => m.status === "unread").map((m) => m.id);
    case "standardType_fmft_followUp": return inFolder(s, "inbox").filter((m) => m.followUpStatus === "marked").map((m) => m.id);
    case "standardType_fmft_deleted": return inFolder(s, "deleted").map((m) => m.id);
    case "standardType_fmft_drafts": return inFolder(s, "drafts").map((m) => m.id);
    case "standardType_fmft_sent": return inFolder(s, "sent").map((m) => m.id);
    default: return [];
  }
}

const nowStamp = () => local(Date.now());

function applyLetter(m: Msg, l: Msg) {
  m.subject = l.subject ?? null;
  m.body = l.body ?? "";
  m.attachments = l.attachments ?? [];
  m.draft = { previousMessageId: l.previousMessageId || undefined, messageType: l.messageType ?? "mdt_new", recipients: JSON.stringify(l.recipients ?? []) };
}

const GROUPS = [
  { id: 132185, name: "Klases audzinātājs" }, { id: 132186, name: "Priekšmetu skolotāji" }, { id: 132187, name: "Skolas administrācija" }, { id: 132188, name: "Klasesbiedri un citi skolēni ar ļoti garu grupas nosaukumu" },
];
const FIRST = ["Aivars", "Inese", "Mārtiņš", "Dace", "Roberts", "Anita", "Edgars", "Laima", "Jānis", "Zane", "Ilze", "Normunds"];
const LAST = ["Ābele", "Bērziņš", "Circenis", "Dombrovska", "Eglītis", "Freimane", "Grīnbergs", "Highfield-Ķirsone", "Immermanis", "Jaunzeme"];

export const routes: Route[] = [
  ["GET", /^\/mail\/folders$/, () => FOLDERS.map(([type, name]) => ({
    type, name,
    actions: [{ type: "type_mfa_delete", name: "Dzēst atzīmētās vēstules" }, { type: "type_mfa_markAllAsRead", name: "Atzīmēt visas kā lasītas" }, { type: "type_mfa_markAsRead", name: "Atzīmēt izvēlētās kā lasītas" }],
    searchTypes: [{ type: "standardType_mfst_author", name: "Pēc autora" }, { type: "standardType_mfst_subject", name: "Pēc tēmas" }],
  }))],

  ["GET", /^\/mail\/message-ids$/, ({ q, ctx }) => ids(storeFor(ctx), q.get("request.folderType") ?? "")],

  ["GET", /^\/mail\/messages$/, ({ q, ctx }) => {
    const s = storeFor(ctx);
    return (q.get("commaSeparatedIds") ?? "").split(",").map((x) => s.messages.get(Number(x))).filter(Boolean);
  }],

  ["GET", /^\/mail\/messages\/(\d+)$/, ({ ctx }, m) => storeFor(ctx).messages.get(Number(m[1])) ?? new ErrRes(404, "Message not found", "NotFound")],

  ["GET", /^\/mail\/messages\/(\d+)\/recipients$/, ({ ctx }, m) => {
    const msg = storeFor(ctx).messages.get(Number(m[1]));
    if (!msg) return new ErrRes(404, "Message not found", "NotFound");
    if (msg.recipientsData?.hideRecipients) return new ErrRes(403, "Recipients are hidden", "Forbidden");
    return [{ id: myId(ctx), name: me(ctx), status: "read" }, { id: AUTHORS[2].id, name: AUTHORS[2].name, status: "unread" }, ...AUTHORS.slice(3, 7).map((a) => ({ id: a.id, name: a.name, status: "read" }))];
  }],

  ["GET", /^\/mail\/recipient-groups$/, () => GROUPS],

  ["GET", /^\/mail\/recipient-groups\/(\d+)\/members$/, (_req, m) => {
    const r = rng("members", m[1]);
    const list = Array.from({ length: 16 }, (_, i) => ({ id: 7_200_000 + (Number(m[1]) % 10) * 100 + i, lastName: r.pick(LAST), firstName: r.pick(FIRST), description: i % 5 === 0 ? "Skolotājs; vēstures un sociālo zinību mācību priekšmetu un fakultatīvo nodarbību vadītājs" : "Skolēns, 10.b" }));
    return [...list, list[2], list[5]]; // the API repeats people
  }],

  ["PATCH", /^\/mail\/messages\/read$/, ({ body, ctx }: Req) => {
    const s = storeFor(ctx);
    for (const id of body?.messageIds ?? []) {
      const m = s.messages.get(id);
      if (m?.status === "unread") Object.assign(m, { status: "read", isNew: false });
    }
    return null;
  }],

  ["POST", /^\/mail\/messages$/, ({ body, ctx }) => {
    const s = storeFor(ctx);
    const id = ++s.nextId;
    const m: Msg = { id, timeCreated: nowStamp(), authorUserId: myId(ctx), attachments: [], isNew: false };
    applyLetter(m, body ?? {});
    s.messages.set(id, m);
    s.folder.set(id, "drafts");
    return { id };
  }],

  ["PUT", /^\/mail\/messages\/(\d+)$/, ({ body, ctx }, m) => {
    const msg = storeFor(ctx).messages.get(Number(m[1]));
    if (!msg) return new ErrRes(404, "Draft not found", "NotFound");
    applyLetter(msg, body ?? {});
    msg.timeCreated = nowStamp();
    return null;
  }],

  ["PUT", /^\/mail\/messages\/(\d+)\/send$/, ({ body, ctx }, m) => {
    const s = storeFor(ctx);
    const msg = s.messages.get(Number(m[1]));
    if (!msg) return new ErrRes(404, "Draft not found", "NotFound");
    applyLetter(msg, body ?? {});
    delete msg.draft;
    msg.authorName = `${me(ctx)}, ${ctx.profile.className}`;
    msg.timeCreated = nowStamp();
    msg.recipientsData = { hideRecipients: false, loadRecipientsSeparately: false, recipients: (body?.recipients ?? []).map((x: Msg) => ({ id: x.id, name: x.name, status: "unread" })) };
    s.folder.set(msg.id, "sent");
    return null;
  }],
];
