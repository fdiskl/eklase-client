// "Pieteikt kavējumu": a parent tells the school about an absence. Shapes and rules: docs/API.md, section 7. Reading was
// checked against E-klase; the three writes follow the official web app's code and have not been tried on a real account.
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, ek, ekWrite, getProfile, isUncertain } from "../../lib/api";
import { isParent } from "../../lib/children";
import { addDays, isoDate, parseDate, plural } from "../../lib/format";
import type { DatePeriod } from "../../lib/types";
import { errorMessage } from "../../ui/States";

interface Signed {
  /** The parent's role ("mamma"), not a name. */
  authorName: string;
  timeModified: string;
}

/** GET /non-attendance-applications (and /{id}). It has no status of its own: once made, it's registered. */
export interface Application {
  id: number;
  isCanceled: boolean;
  reasonText: string;
  absencePeriod: DatePeriod;
  /** The period is over. */
  isExpired: boolean;
  createdBy: Signed;
  canceledBy?: Signed;
  /** Only at schools that pass a refusal of school meals on to the caterer; the status is that refusal's. */
  cateringRequest?: { isCateringCanceled: boolean; destinationSystemType: string; statusType: "New" | "Confirmed" | "Error" | "Canceled" | (string & {}) };
}

/** GET /non-attendance-applications/properties */
export interface ApplicationRules {
  validPeriod: DatePeriod;
  /** Longest absence in days, both ends included. */
  periodLimitInDays: number;
  isCateringEnabled: boolean;
  isRigaCateringEnabled: boolean;
}

const KEY = ["attendance", "applications"];
const PATH = "/non-attendance-applications";
/** An answer from E-klase won't change by asking again; a dropped connection might. */
const retry = (n: number, e: Error) => !(e instanceof ApiError) && n < 1;

/** The child's applications this study year, newest period first. */
export const useApplications = () =>
  useQuery({
    queryKey: [...KEY, "list"],
    queryFn: () => ek<Application[] | null>(PATH),
    select: (xs) => [...(xs ?? [])].sort((a, b) => b.absencePeriod.from.localeCompare(a.absencePeriod.from)),
    enabled: isParent(),
    retry,
  });

const rulesQuery = queryOptions({ queryKey: [...KEY, "rules"], queryFn: () => ek<ApplicationRules>(`${PATH}/properties`), retry });
export const useRules = (enabled: boolean) => useQuery({ ...rulesQuery, enabled });

/** The school doesn't take applications (or this account may not make them). */
export const isUnavailable = (e: unknown) => e instanceof ApiError && e.status === 403;

/** While the caterer's answer is on its way, ask for it as the official app does: every 2 s, 15 times at most. */
const POLL_MS = 2000;
const POLL_MAX = 15;

export const useApplication = (id: number | null, listed: Application | undefined) =>
  useQuery({
    queryKey: [...KEY, "one", id],
    queryFn: () => ek<Application>(`${PATH}/${id}`),
    enabled: id !== null,
    placeholderData: listed,
    retry,
    refetchInterval: (q) => (q.state.data?.cateringRequest?.statusType === "New" && q.state.dataUpdateCount < POLL_MAX ? POLL_MS : false),
  });

export interface Draft {
  /** YYYY-MM-DD, both included. */
  from: string;
  to: string;
  reason: string;
  /** Null until answered; only asked at schools with meals. */
  meals: boolean | null;
}

/** The last day an absence starting on `from` may have. */
export function lastDay(rules: ApplicationRules, from: string): string {
  const limit = isoDate(addDays(parseDate(`${from}T00:00:00`), rules.periodLimitInDays - 1));
  const end = rules.validPeriod.to.slice(0, 10);
  return limit < end ? limit : end;
}

export type Problems = Partial<Record<keyof Draft, string>>;
export function check(d: Draft, rules: ApplicationRules): Problems {
  const out: Problems = {};
  const first = rules.validPeriod.from.slice(0, 10);
  const end = rules.validPeriod.to.slice(0, 10);
  if (!d.from) out.from = "Norādi pirmo dienu.";
  else if (d.from < first) out.from = "Kavējumu par pagājušām dienām pieteikt nevar.";
  else if (d.from > end) out.from = "Šī diena ir pēc mācību gada beigām.";
  if (!d.to) out.to = "Norādi pēdējo dienu.";
  else if (!out.from && d.to < d.from) out.to = "Pēdējā diena ir pirms pirmās.";
  else if (!out.from && d.to > end) out.to = "Šī diena ir pēc mācību gada beigām.";
  else if (!out.from && d.to > lastDay(rules, d.from)) out.to = `Vienā pieteikumā var būt ne vairāk kā ${plural(rules.periodLimitInDays, "diena", "dienas")}.`;
  if (!d.reason.trim()) out.reason = "Ieraksti iemeslu.";
  if (rules.isCateringEnabled && d.meals === null) out.meals = "Izvēlies, vai ēdināšana vajadzīga.";
  return out;
}

export function useApplicationWrites() {
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: KEY });
  // Named outright rather than taken from the selection when the request leaves: this must reach the child on screen.
  const child = (): Record<string, string> => {
    const p = getProfile();
    return p ? { "x-profile-id": p.profileId, "x-class-id": String(p.classId) } : {};
  };
  return {
    apply: (d: Draft, rules: ApplicationRules) =>
      ekWrite<Application>(
        "POST",
        PATH,
        {
          // Whole days. The last one is given by its midnight; E-klase extends it to the day's end.
          datePeriod: { from: `${d.from}T00:00:00.000`, to: `${d.to}T00:00:00.000` },
          applicationText: d.reason.trim(),
          ...(rules.isCateringEnabled && { isCateringCanceled: !d.meals }),
        },
        { ...child(), "x-attempt-id": crypto.randomUUID() },
      ).finally(refresh),
    cancel: (id: number) => ekWrite("DELETE", `${PATH}/${id}`, undefined, child()).finally(refresh),
    /** Send a meal refusal that failed again. */
    resendMeals: (id: number) => ekWrite("PUT", `${PATH}/${id}/catering`, undefined, child()).finally(refresh),
  };
}

export function writeError(e: unknown): string {
  if (e instanceof ApiError && e.code === "NonAttendanceRequestPeriodOverlaps") return "Šajā laikā kavējums jau ir pieteikts. Izvēlies citas dienas vai vispirms atsauc esošo pieteikumu.";
  if (isUnavailable(e)) return "Šī skola pieteikumus E-klasē nepieņem.";
  if (isUncertain(e)) return "E-klase neatbildēja, tāpēc nav zināms, vai tas izdevās. Pirms mēģini vēlreiz, pārbaudi pieteikumu sarakstu.";
  return errorMessage(e);
}
