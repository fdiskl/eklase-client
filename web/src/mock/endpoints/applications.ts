// /non-attendance-applications ("Pieteikt kavējumu") of the parent demo, kept in memory until the page is reloaded.
//
// List, detail, properties and the error for an ended year have the shapes a real parent account gave (docs/API.md,
// section 7). The writes follow the official web app's code and were never tried for real: which status a rejected
// request gets, and every rejection but the overlap one, is a guess.
//
// An application itself has no status: it counts at once. Only `cateringRequest` (schools that pass the refusal of
// school meals on to the caterer) goes New -> Confirmed or Error, and is absent at schools without it.
// To see a failed refusal, use a reason containing "kļūda"; PUT …/catering then sends it again and succeeds.
import type { Ctx } from "../model/profiles";
import { daysBetween, firstSchoolDayFrom } from "../model/schedule";
import { hash } from "../rand";
import { ErrRes, type Route } from "../router";
import { addDays, endOfDayStamp, iso, parse, stamp, today } from "../time";
import { forbidden } from "./attendance";

interface Period {
  from: string;
  to: string;
}
interface Signed {
  authorName: string;
  timeModified: string;
}
interface CateringRequest {
  isCateringCanceled: boolean;
  destinationSystemType: "Riga" | "Milly" | "None";
  statusType: "New" | "Confirmed" | "Error";
  cateringPeriod: Period;
  canceledPeriod?: Period;
}
interface Application {
  id: number;
  isCanceled: boolean;
  reasonText: string;
  absencePeriod: Period;
  canceledPeriod?: Period;
  isExpired: boolean;
  createdBy: Signed;
  canceledBy?: Signed;
  cateringRequest?: CateringRequest;
}
interface Store {
  apps: Application[];
  nextId: number;
  /** Catering requests on their way: when they are answered and how (by application id) */
  pending: Map<number, { at: number; status: "Confirmed" | "Error" }>;
}

const LIMIT_DAYS = 30;
const ANSWER_MS = 4000;
const REASONS = ["Slikti jūtas, paliks mājās.", "Temperatūra un klepus, skolā nebūs.", "Labdien! Bērns ir saslimis, plānota ārsta vizīte.", "Sāp vēders."];

const stores = new Map<string, Store>();
const wholeDays = (from: Date, to: Date): Period => ({ from: stamp(from), to: endOfDayStamp(to) });
const dateOnly = (s: string) => s.slice(0, 10);
const pad = (n: number, len = 2) => String(n).padStart(len, "0");
const now = (): string => {
  const d = new Date();
  return `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}0000`;
};

/** Reason given in advance for an absent day, by date: the class teacher's excuse quotes it (/absence-excuses). */
export const reasonsByDay = (ctx: Ctx) => new Map(storeFor(ctx).apps.filter((a) => !a.isCanceled).map((a) => [dateOnly(a.absencePeriod.from), a.reasonText]));

function storeFor(ctx: Ctx): Store {
  const hit = stores.get(ctx.key);
  if (hit) return hit;
  const riga = ctx.profile.school.applications === "riga";
  const s: Store = { apps: [], nextId: 5_000_000 + ctx.profile.classId * 1000, pending: new Map() };
  const add = (from: Date, to: Date, reasonText: string, createdAt: string, refuseMeals: boolean, extra: Partial<Application> = {}) => {
    const absencePeriod = wholeDays(from, to);
    s.apps.push({
      id: ++s.nextId, isCanceled: false, reasonText, absencePeriod, isExpired: to < today(), createdBy: { authorName: "mamma", timeModified: createdAt }, ...extra,
      ...(riga ? { cateringRequest: { isCateringCanceled: refuseMeals, destinationSystemType: refuseMeals ? "Riga" : "None", statusType: "Confirmed", cateringPeriod: absencePeriod } } : {}),
    });
  };
  // Years from before the school used applications have none.
  if (ctx.profile.yearOffset > 1) {
    stores.set(ctx.key, s);
    return s;
  }
  const last = ctx.year.isCurrent ? addDays(today(), -1) : ctx.year.end;
  for (const d of daysBetween(ctx, ctx.year.start, last)) {
    if (!d.entries.length) continue;
    const h = hash("application", ctx.key, iso(d.date));
    if (d.entries.every((e) => e.absent === "s")) {
      // Announced the evening before, or early the same morning.
      add(d.date, d.date, REASONS[h % REASONS.length], h % 2 ? `${iso(addDays(d.date, -1))}T19:20:10.1230000` : `${iso(d.date)}T07:05:30.4560000`, h % 4 !== 0);
    } else if (!d.entries.some((e) => e.absent) && h % 41 === 0) {
      // Announced, then called off: the child was at school after all.
      add(d.date, d.date, "Ģimenes apstākļu dēļ.\nJa plāni mainīsies, pieteikumu atsaukšu.", `${iso(addDays(d.date, -2))}T16:40:20.7890000`, false, {
        isCanceled: true, canceledPeriod: wholeDays(d.date, d.date), canceledBy: { authorName: "mamma", timeModified: `${iso(addDays(d.date, -1))}T20:15:05.120` },
      });
    }
  }
  // One still ahead, several days long, made by the other parent.
  const from = firstSchoolDayFrom(addDays(today(), 12));
  if (riga && ctx.year.isCurrent && addDays(from, 2) <= ctx.year.end) add(from, addDays(from, 2), "Ģimenes ceļojums.", `${iso(addDays(today(), -1))}T20:30:45.3210000`, true);
  stores.set(ctx.key, s);
  return s;
}

function settle(s: Store) {
  for (const [id, p] of s.pending) {
    if (Date.now() < p.at) continue;
    const c = s.apps.find((a) => a.id === id)?.cateringRequest;
    if (c) c.statusType = p.status;
    s.pending.delete(id);
  }
}

function sendCatering(s: Store, a: Application, fails: boolean) {
  a.cateringRequest!.statusType = "New";
  s.pending.set(a.id, { at: Date.now() + ANSWER_MS, status: fails ? "Error" : "Confirmed" });
}

const domainError = (message: string, code?: string) => new ErrRes(400, message, "DomainError", code);
const invalid = (message: string) => new ErrRes(400, message, "ValidationError");
const yearEnded = () => domainError("Kavējuma pieteikumu nevar iesniegt par mācību gadu, kas jau ir beidzies.", "NonAttendanceRequestStudyYearEnded");
const notFound = () => new ErrRes(404, "Kavējuma pieteikums nav atrasts.", "NotFound");

/** "+02:00", as in the one field that carries it */
const offset = (d: Date) => {
  const m = -d.getTimezoneOffset();
  return `${m < 0 ? "-" : "+"}${pad(Math.floor(Math.abs(m) / 60))}:${pad(Math.abs(m) % 60)}`;
};

type Handler = Route[2];
/** Schools without the feature refuse all of it, exactly like a student account. */
const guarded = (h: Handler): Handler => (req, m) => (req.ctx.profile.school.applications === "forbidden" ? forbidden() : h(req, m));

const PATH = "^/non-attendance-applications";
const find = (ctx: Ctx, m: RegExpExecArray) => {
  const s = storeFor(ctx);
  settle(s);
  return { s, app: s.apps.find((a) => a.id === Number(m[1])) };
};

export const routes: Route[] = [
  ["GET", new RegExp(`${PATH}$`), guarded(({ ctx }) => {
    const s = storeFor(ctx);
    settle(s);
    return [...s.apps].reverse();
  })],

  ["GET", new RegExp(`${PATH}/properties$`), guarded(({ ctx }) => {
    if (!ctx.year.isCurrent) return yearEnded();
    const riga = ctx.profile.school.applications === "riga";
    return { validPeriod: { from: `${stamp(today())}${offset(today())}`, to: endOfDayStamp(ctx.year.end) }, periodLimitInDays: LIMIT_DAYS, isCateringEnabled: riga, isRigaCateringEnabled: riga };
  })],

  ["GET", new RegExp(`${PATH}/(\\d+)$`), guarded(({ ctx }, m) => find(ctx, m).app ?? notFound())],

  ["POST", new RegExp(`${PATH}$`), guarded(({ ctx, body }) => {
    if (!ctx.year.isCurrent) return yearEnded();
    const DATE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?$/;
    const p = body?.datePeriod;
    if (!DATE.test(p?.from ?? "") || !DATE.test(p?.to ?? "")) return invalid("Nav norādīts kavējuma periods.");
    const from = parse(p.from);
    const to = parse(p.to);
    const reasonText = String(body.applicationText ?? "").trim();
    if (!reasonText) return invalid("Nav norādīts kavējuma iemesls.");
    if (from < today() || to < from || to > ctx.year.end) return invalid("Nederīgs kavējuma periods.");
    if (addDays(from, LIMIT_DAYS - 1) < to) return invalid(`Kavējuma periods nevar būt garāks par ${LIMIT_DAYS} dienām.`);
    const riga = ctx.profile.school.applications === "riga";
    if (riga && typeof body.isCateringCanceled !== "boolean") return invalid("Nav norādīts, vai ir nepieciešama ēdināšana.");

    const s = storeFor(ctx);
    if (s.apps.some((a) => !a.isCanceled && dateOnly(a.absencePeriod.from) <= iso(to) && iso(from) <= dateOnly(a.absencePeriod.to)))
      return domainError("Norādītajā periodā jau ir reģistrēts kavējuma pieteikums.", "NonAttendanceRequestPeriodOverlaps");

    const absencePeriod = wholeDays(from, to);
    const app: Application = { id: ++s.nextId, isCanceled: false, reasonText, absencePeriod, isExpired: false, createdBy: { authorName: "tētis", timeModified: now() } };
    if (riga) {
      const refused = body.isCateringCanceled as boolean;
      app.cateringRequest = { isCateringCanceled: refused, destinationSystemType: refused ? "Riga" : "None", statusType: "Confirmed", cateringPeriod: absencePeriod };
      if (refused) sendCatering(s, app, /kļūda/i.test(reasonText));
    }
    s.apps.push(app);
    return app;
  })],

  ["DELETE", new RegExp(`${PATH}/(\\d+)$`), guarded(({ ctx }, m) => {
    const { s, app } = find(ctx, m);
    if (!app) return notFound();
    if (app.isCanceled || app.isExpired) return domainError("Šo pieteikumu vairs nevar atsaukt.");
    Object.assign(app, { isCanceled: true, canceledPeriod: app.absencePeriod, canceledBy: { authorName: "tētis", timeModified: now() } });
    const c = app.cateringRequest;
    if (c?.isCateringCanceled) {
      c.canceledPeriod = c.cateringPeriod;
      sendCatering(s, app, false);
    }
    return null;
  })],

  // Sends a failed meal refusal again.
  ["PUT", new RegExp(`${PATH}/(\\d+)/catering$`), guarded(({ ctx }, m) => {
    const { s, app } = find(ctx, m);
    if (!app?.cateringRequest) return notFound();
    if (app.cateringRequest.statusType === "Error") sendCatering(s, app, false);
    return null;
  })],
];
