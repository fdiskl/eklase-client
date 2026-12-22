// /non-attendances/statistics, /absence-excuses (both take datePeriodModel.from/to)
import type { Ctx } from "../model/profiles";
import { daysBetween, type Entry } from "../model/schedule";
import { hash } from "../rand";
import { ErrRes, type Route } from "../router";
import { endOfDayStamp, iso, parse, stamp, stampAt, today } from "../time";

/** Only parents can apply for an absence; the parent demo's routes (./parent) come before this one. */
export const forbidden = () => new ErrRes(403, "An unexpected error occurred.", "SecurityError");

/** A day is justified when it was sickness, or (for single skipped lessons) when the parents excused it. */
export const justified = (ctx: Ctx, e: Entry) => e.absent === "s" || hash(ctx.key, iso(e.date)) % 2 === 0;

export function range(q: URLSearchParams, ctx: Ctx) {
  const from = parse(q.get("datePeriodModel.from") ?? stamp(ctx.year.start));
  const to = parse(q.get("datePeriodModel.to") ?? stamp(today()));
  return daysBetween(ctx, from < ctx.year.start ? ctx.year.start : from, to > today() ? today() : to);
}

export const routes: Route[] = [
  ...["GET", "POST", "PUT", "DELETE"].map((m): Route => [m, /^\/non-attendance-applications(\/|$)/, forbidden]),

  ["GET", /^\/non-attendances\/statistics$/, ({ q, ctx }) => {
    const days = range(q, ctx);
    const lessons = days.reduce((a, d) => a + d.entries.length, 0);
    const day = (d: (typeof days)[number], just: boolean) => ({
      date: stamp(d.date),
      nonAttendances: d.entries.filter((e) => e.absent && justified(ctx, e) === just).map((e) => ({
        id: e.evaluation.id, disciplineName: e.subject.name, disciplineType: "MandatoryContent", value: "n", type: just ? e.absent : null,
      })),
    });
    const j = days.map((d) => day(d, true)).filter((d) => d.nonAttendances.length);
    const nj = days.map((d) => day(d, false)).filter((d) => d.nonAttendances.length);
    const count = (list: typeof j, f: (t: string | null) => boolean) => list.reduce((a, d) => a + d.nonAttendances.filter((x) => f(x.type as string | null)).length, 0);
    return {
      justified: j, nonJustified: nj,
      disciplineTypes: [
        { type: "MandatoryContent", attendableLessonsCount: lessons, total: count(j, () => true) + count(nj, () => true), justifiedCount: count(j, () => true), sicknessCount: count(j, (t) => t === "s"), otherCount: count(j, (t) => t === "c"), nonJustifiedCount: count(nj, () => true) },
        ...["InterestEducation", "OptionalLesson", "ExtendedDay"].map((type) => ({ type, attendableLessonsCount: 0, total: 0, justifiedCount: 0, sicknessCount: 0, otherCount: 0, nonJustifiedCount: 0 })),
      ],
    };
  }],

  ["GET", /^\/absence-excuses$/, ({ q, ctx }) => {
    const days = range(q, ctx);
    const out: unknown[] = [];
    for (const d of days) {
      const es = d.entries.filter((e) => e.absent);
      if (!es.length) continue;
      const sick = es.some((e) => e.absent === "s");
      if (!sick && !es.some((e) => justified(ctx, e))) continue;
      out.push({
        period: { from: stamp(d.date), to: endOfDayStamp(d.date) }, type: sick ? "Sickness" : "Other",
        notes: sick && hash(iso(d.date)) % 3 === 0
          ? "Vecāku komentārs: Bērns saslima ar augšējo elpceļu infekciju, ārsts ieteica palikt mājās. Mājasdarbus un nokavēto vielu apgūs patstāvīgi; ja būs jautājumi, sazināšos ar skolotājiem. Atvainojos par neērtībām un pateicos par sapratni!"
          : hash(iso(d.date)) % 3 === 1 ? "Ģimenes apstākļi." : null,
        timeCreated: stampAt(d.date, 7, 42), authorUserId: 7_000_001, authorName: "Priedniece Marta",
      });
    }
    return out;
  }],
];
