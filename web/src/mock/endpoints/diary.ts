// /diary, /test-schedules
import { daysBetween } from "../model/schedule";
import { SUBJECTS, teacherName } from "../model/subjects";
import type { Route } from "../router";
import { addDays, parse, stamp, stampAt, today } from "../time";

export const routes: Route[] = [
  ["GET", /^\/diary$/, ({ q, ctx }) => {
    const from = parse(q.get("from") ?? stamp(today()));
    const to = parse(q.get("to") ?? stamp(addDays(from, 6)));
    if (+to - +from > 400 * 86_400_000) return [];
    return daysBetween(ctx, from, to).map((d) => d.diary);
  }],

  ["GET", /^\/test-schedules$/, ({ ctx }) => {
    const t = today();
    const out: unknown[] = [];
    for (const d of daysBetween(ctx, t, addDays(t, 56))) {
      const tests = d.entries.filter((e) => e.isTest);
      if (!tests.length) continue;
      out.push({
        date: stamp(d.date),
        scheduledTests: tests.map((e) => ({
          discipline: { name: e.subject.name, teacherNames: [teacherName(e.subject), ...(e.subject === SUBJECTS[1] ? ["Papildu Skolotāja"] : [])] },
          lastModification: { authorName: teacherName(e.subject), timeModified: stampAt(addDays(d.date, -9), 9, 14) },
          description: e.lesson.scheduledTests[0]?.description ?? { text: "<p>Pārbaudes darbs</p>", attachments: [] },
          lessonNumberInDiary: e.n,
        })),
      });
    }
    return out;
  }],
];
