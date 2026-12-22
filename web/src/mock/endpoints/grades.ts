// /journals, /journal-reports, /evaluations/summary, /evaluations/{id}, /evaluation-ratings, /test-reports/{id}
import type { Ctx } from "../model/profiles";
import { dayOf, daysBetween, subjectEntries, type Entry } from "../model/schedule";
import { SUBJECTS, teacherName, type Subject } from "../model/subjects";
import { ErrRes, type Route } from "../router";
import { rng, type Rng } from "../rand";
import { addDays, fromDayNumber, parse, stamp, stampAt, today } from "../time";

const lv = (n: number, digits = 2) => n.toFixed(digits).replace(".", ",");
const isPct = (v: string) => v.endsWith("%");
/** Value on the 1–10 scale, or null for n/AP/ns. Percentages are not mixed in. */
const numeric = (v: string) => (/^\d+$/.test(v) ? Number(v) : null);
const percent = (v: string) => (isPct(v) ? parseFloat(v) : null);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** The grade as the API lists it (diary/summary/journal shape). */
const gradeOf = (e: Entry) => e.evaluation;

function chart(r: Rng, own: number, spread: number, lo: number, hi: number, digits: number) {
  const mates = Array.from({ length: 23 }, () => Math.max(lo, Math.min(hi, own + (r.next() - 0.5) * 2 * spread)));
  const all = [...mates, own].sort((a, b) => b - a);
  const idx = all.indexOf(own);
  const avg = mean(all);
  return {
    chartItems: all.map((x) => Number(x.toFixed(digits))),
    studentPlace: idx + 1,
    indexOfStudentEvaluation: idx,
    averageClassEvaluation: { value: Number(avg.toFixed(2)), stringValue: digits === 0 ? lv(avg, 2) : lv(avg, 2) },
    studentEvaluation: { value: Number(own.toFixed(2)), stringValue: lv(own, 2) },
  };
}

function journalReport(ctx: Ctx, s: Subject, from: Date, to: Date) {
  const entries = subjectEntries(ctx, s, from, to);
  const r = rng("report", ctx.key, s.disciplineId);
  const grades = entries.map(gradeOf).filter(Boolean);
  const nums = grades.map((g) => numeric(g.value)).filter((x): x is number => x != null);
  const pcts = grades.map((g) => percent(g.value)).filter((x): x is number => x != null);
  const wEntries = entries.filter((e) => e.evaluation?.isWeighted && e.weight && numeric(e.evaluation.value) != null);
  const wVals = wEntries.map((e) => [numeric(e.evaluation.value)!, e.weight!] as const);
  const wSum = wVals.reduce((a, [, w]) => a + w, 0);
  const absent = entries.filter((e) => e.absent);
  const attendable = entries.length;
  const nonAtt = (e: Entry) => ({ id: e.evaluation.id, disciplineName: s.name, disciplineType: "MandatoryContent", value: "n", type: e.absent });
  return {
    teacherName: teacherName(s),
    journalItems: entries.map((e) => ({
      date: stamp(e.date),
      lessonNumber: e.n, entryType: "realLesson", lessonTypeGlobalIdentity: e.isTest ? "ltid_Test" : "ltid_Lesson", isTest: e.isTest, isDraft: false,
      isWeightedEvaluation: !!e.evaluation?.isWeighted,
      record: {
        lesson: {
          subjectWithAttachments: e.lesson.lessonSubjects?.[0]?.value ?? null, homeTasks: [],
          lessonType: e.isTest ? "Pārbaudes darbs" : "Mācību stunda", lessonTypeCode: e.isTest ? "ltid_Test" : "ltid_Lesson",
          evaluation: e.evaluation,
        },
      },
    })),
    charts: {
      decimalChartData: nums.length ? chart(r, mean(nums), 1.8, 3, 10, 2) : null,
      percentChartData: pcts.length ? chart(r, mean(pcts), 16, 10, 100, 2) : null,
      weightedChartData: wSum ? { ...chart(r, mean(wVals.map(([v, w]) => v * w / (wSum / wVals.length))), 1.6, 3, 10, 2), indexOfStudentEvaluation: -1 } : null,
    },
    allEvaluationsCharts: [
      { type: "Numeric", chartItems: entries.filter((e) => numeric(e.evaluation?.value ?? "") != null).map((e) => ({ value: numeric(e.evaluation.value)!, lessonDate: e.evaluation.lesson.date })) },
      { type: "Percent", chartItems: entries.filter((e) => percent(e.evaluation?.value ?? "") != null).map((e) => ({ value: percent(e.evaluation.value)!, lessonDate: e.evaluation.lesson.date })) },
    ],
    thirdPartyEvents: [],
    nonAttendancesByType: {
      justified: absent.map(nonAtt), nonJustified: [], total: absent.length, attendableLessonsCount: attendable,
    },
  };
}

/** Find the entry behind an evaluation id (ids encode day number and lesson number, see model/schedule). */
function entryById(ctx: Ctx, id: number): Entry | undefined {
  const rest = id - 1_000_000_000;
  if (rest < 0) return undefined;
  const date = fromDayNumber(Math.floor(rest / 100));
  // dayNumber is stored modulo 100000, which is still far above today's value, so this is exact.
  return dayOf(ctx, date).entries.find((e) => e.evaluation?.id === id);
}

function classScores(r: Rng, own: number | null, mean_: number) {
  const items = Array.from({ length: 23 }, () => Math.max(1, Math.min(10, Math.round(mean_ + (r.next() - 0.5) * 5))));
  if (own != null) items.push(own);
  return items.sort((a, b) => b - a);
}

export const routes: Route[] = [
  ["GET", /^\/journals$/, ({ ctx }) => SUBJECTS.map((s) => ({
    journalId: { classId: ctx.profile.classId, disciplineId: s.disciplineId, groupIndex: 1, joinedGroupId: 0 },
    name: s.name, journalTeachers: [{ firstName: s.teacher.first, lastName: s.teacher.last }],
  }))],

  ["GET", /^\/journal-reports$/, ({ q, ctx }) => {
    const s = SUBJECTS.find((x) => x.disciplineId === Number(q.get("disciplineId")));
    if (!s) return new ErrRes(404, "Journal not found", "NotFound");
    return journalReport(ctx, s, parse(q.get("from") ?? stamp(ctx.year.start)), parse(q.get("to") ?? stamp(today())));
  }],

  ["GET", /^\/evaluations\/summary$/, ({ ctx }) => {
    const from = addDays(today(), -60);
    const all = daysBetween(ctx, from < ctx.year.start ? ctx.year.start : from, today())
      .flatMap((d) => d.entries.filter((e) => e.evaluation))
      .map((e) => ({ ...e.evaluation, disciplineName: e.subject.name }))
      .sort((a, b) => b.timeCreated.localeCompare(a.timeCreated));
    return { evaluations: all.slice(0, 80), nonAttendances: null };
  }],

  ["GET", /^\/evaluations\/(\d+)$/, ({ ctx }, m) => {
    const id = Number(m[1]);
    const e = entryById(ctx, id);
    if (!e) return new ErrRes(404, "Evaluation not found", "NotFound");
    const ev = e.evaluation;
    const own = numeric(ev.value) ?? (percent(ev.value) != null ? Math.round(percent(ev.value)! / 10) : null);
    const items = classScores(rng("evstat", id), own, e.subject.skill - 0.5);
    return {
      evaluation: {
        id, value: ev.value, authorName: teacherName(e.subject), timeCreated: ev.timeCreated,
        evaluationWeight: e.weight ? `${lv(e.weight)}%` : null,
        testNotes: e.isTest ? "Labi izpildīts darbs; pievērs uzmanību pareizrakstībai un uzdevumu noformēšanai. Nākamreiz sāc ar grūtākajiem uzdevumiem." : "",
        achievementRecordText: null,
      },
      lesson: {
        type: ev.lesson.type, lessonDate: ev.lesson.date, lessonSubject: e.lesson.lessonSubjects?.[0]?.value ?? null,
        disciplineName: e.subject.name, testId: e.isTest ? id : null, lessonNumberInDiary: e.n,
        creation: { authorName: teacherName(e.subject), timeCreated: ev.timeCreated },
        lastModification: { authorName: teacherName(e.subject), timeModified: ev.timeCreated },
      },
      editedEvaluations: ev.editedEvaluation ? [{ value: ev.editedEvaluation.value, authorName: teacherName(e.subject), timeModified: stampAt(addDays(parse(ev.lesson.date), 1), 10, 3) }] : [],
      statistics: own == null ? null : { chartItems: items, studentPlace: items.indexOf(own) + 1, indexOfStudentEvaluation: items.indexOf(own), averageClassEvaluation: lv(mean(items)) },
    };
  }],

  ["GET", /^\/evaluation-ratings$/, ({ q, ctx }) => {
    const from = parse(q.get("datePeriodModel.from") ?? stamp(ctx.year.start));
    const to = parse(q.get("datePeriodModel.to") ?? stamp(today()));
    const r = rng("ratings", ctx.key);
    const cn = (v: number) => ({ value: Number(v.toFixed(2)), stringValue: lv(v) });
    const entry = (type: string, pick: (e: Entry) => number | null, lo: number, hi: number) => {
      const per = SUBJECTS.map((s) => {
        const xs = subjectEntries(ctx, s, from, to).flatMap((e) => {
          const v = pick(e);
          return v == null ? [] : [{ v, w: type === "Weighted" ? e.weight! : 1 }];
        });
        const own = xs.reduce((a, x) => a + x.v * x.w, 0) / xs.reduce((a, x) => a + x.w, 0);
        return xs.length ? { s, own, cls: Math.max(lo, Math.min(hi, own + (r.next() - 0.5) * (hi - lo) / 6)) } : null;
      }).filter((x): x is NonNullable<typeof x> => !!x);
      if (!per.length) return null;
      const mates = (own: number) => Array.from({ length: 23 }, () => ({ evaluation: cn(Math.max(lo, Math.min(hi, own + (r.next() - 0.5) * (hi - lo) / 3))), isCurrentStudent: false }));
      const tot = (xs: number[]) => cn(mean(xs));
      return {
        type,
        charts: {
          averageEvaluationsByDisciplineChart: {
            chartValues: per.map((x) => ({ disciplineId: x.s.disciplineId, disciplineName: x.s.name, averageClassEvaluation: cn(x.cls), averageStudentEvaluation: cn(x.own), isStudentEvaluationHigherOrEqualToClassEvaluation: x.own >= x.cls })),
            averageClassEvaluationTotal: tot(per.map((x) => x.cls)), averageStudentEvaluationTotal: tot(per.map((x) => x.own)),
          },
          studentAverageEvaluationsCharts: {
            chartsByDiscipline: per.map((x) => ({ disciplineId: x.s.disciplineId, disciplineName: x.s.name, averageClassEvaluationTotal: cn(x.cls), chartValues: [...mates(x.own), { evaluation: cn(x.own), isCurrentStudent: true }].sort((a, b) => b.evaluation.value - a.evaluation.value) })),
            summaryChartForAllDisciplines: { averageClassEvaluationTotal: tot(per.map((x) => x.cls)), chartValues: [...mates(mean(per.map((x) => x.own))), { evaluation: cn(mean(per.map((x) => x.own))), isCurrentStudent: true }].sort((a, b) => b.evaluation.value - a.evaluation.value) },
          },
        },
      };
    };
    return [
      entry("Numeric", (e) => numeric(e.evaluation?.value ?? ""), 3, 10),
      entry("Percent", (e) => percent(e.evaluation?.value ?? ""), 10, 100),
      entry("Weighted", (e) => (e.evaluation?.isWeighted && e.weight ? numeric(e.evaluation.value) : null), 3, 10),
    ].filter(Boolean);
  }],

  ["GET", /^\/test-reports\/(\d+)$/, ({ ctx }, m) => {
    const id = Number(m[1]);
    const e = entryById(ctx, id);
    if (!e || !e.isTest) return new ErrRes(404, "Test report not found", "NotFound");
    const r = rng("test", id);
    const ev = e.evaluation;
    const qs = ["Teksta vārdos ievieto trūkstošos burtus.", "Atrisini vienādojumu un pārbaudi atrisinājumu, uzrakstot pilnu risinājuma gaitu un secinājumus.", "Pasvītro dialogā atbilstošu prievārdu un ieraksti atbilstošu noteikto artikulu.", "Uzraksti īsu eseju (80–100 vārdu) par doto tēmu.", "Pārveido formulas un aprēķini vērtības, norādot mērvienības.", `Izlasi saiti un atbildi: ${"https://example.org/uzdevums/" + "x".repeat(60)}`];
    const items = qs.map((text, i) => {
      const max = r.int(6, 20);
      const own = r.int(Math.floor(max / 2), max);
      return {
        orderNumber: i + 1, questionText: text, maxPoints: String(max), pointsOfStudent: String(own), classAveragePoints: lv(max * (0.55 + r.next() * 0.35)),
        chartItems: Array.from({ length: 12 }, (_, k) => ({ value: lv(Math.max(0, 100 - k * r.int(3, 9)), 2), place: k + 1, isCurrentUser: k === 4 })),
      };
    });
    const max = items.reduce((a, x) => a + Number(x.maxPoints), 0);
    const own = items.reduce((a, x) => a + Number(x.pointsOfStudent), 0);
    return {
      averageClassEvaluation: lv(e.subject.skill - 0.6), averageClassPointPercentage: `${lv(70 + r.next() * 15)}%`, date: ev.lesson.date, disciplineName: e.subject.name,
      evaluationType: isPct(ev.value) ? "Percent" : "Numeric", studentEvaluation: ev.value, studentPointPercentage: `${lv((own / max) * 100)}%`,
      totals: { averageClassPoints: lv(max * 0.75), maxTestPoints: String(max), pointsOfStudent: String(own) },
      testSubject: e.lesson.lessonSubjects?.[0]?.value ?? null,
      testQuestionReportItems: items,
      chartItems: Array.from({ length: 24 }, (_, k) => ({ value: lv(Math.max(8, 98 - k * 3.4)), place: k + 1, isCurrentUser: k === 7 })),
      evaluationScaleItems: Array.from({ length: 10 }, (_, k) => ({ evaluationValue: String(10 - k), points: lv(max * (1 - k * 0.09), 0), percent: lv(100 - k * 9, 0), isCurrentUserEvaluation: String(10 - k) === ev.value })),
    };
  }],
];
