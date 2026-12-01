import { dayMonthShort, fmtNum } from "../../lib/format";
import { gradeColor } from "../../ui/Grade";
import type { GradeEntry, Scale } from "./data";
import { fmtAvg, scaleMax } from "./format";
import { monthTicks, ts } from "./Trend";
import { useWidth } from "./useWidth";
import s from "./Chart.module.css";

interface Props {
  grades: GradeEntry[];
  scale: Exclude<Scale, "other">;
  from: string;
  to: string;
  studentAvg: number | null;
  classAvg: number | null;
  onPick: (id: number) => void;
}

/**
 * Dot chart of one grading scale over the period. Each grade is a dot coloured by its value: ordinary grades are rings,
 * tests are larger solid dots. Your average is a solid line, the class average a dashed one.
 * Every grade is also in the list below the chart, so the dots are a mouse shortcut, not the only way in.
 */
export function GradeChart({ grades, scale, from, to, studentAvg, classAvg, onPick }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const H = 200;
  const pad = { l: 30, r: 14, t: 14, b: 26 };
  const max = scaleMax(scale);
  const min = scale === "percent" ? 0 : 1;
  const ticks = scale === "percent" ? [0, 25, 50, 75, 100] : [2, 4, 6, 8, 10];

  const t0 = ts(from);
  const lastGrade = grades.length ? ts(grades[grades.length - 1].date) : t0;
  const t1 = Math.max(Math.min(ts(to), Date.now()), lastGrade, t0 + 14 * 86_400_000);
  const iw = Math.max(0, width - pad.l - pad.r);
  const ih = H - pad.t - pad.b;
  const x = (t: number) => pad.l + ((t - t0) / (t1 - t0)) * iw;
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min)) * ih;

  const months = monthTicks(t0, t1);
  const every = iw / Math.max(1, months.length) < 44 ? 2 : 1;

  const pts = grades.map((g) => ({ g, cx: x(ts(g.date)), cy: y(g.n!) }));
  const unit = scale === "percent" ? "%" : "";
  const summary =
    `${grades.length} ${scale === "percent" ? "procentu vērtējumi" : "atzīmes"} no ${dayMonthShort(from)}: ` +
    grades.map((g) => `${g.value}${g.isTest ? " (pārbaudes darbs)" : ""} ${dayMonthShort(g.date)}`).join(", ") +
    ". " +
    (grades.length ? `Zemākā ${fmtNum(Math.min(...grades.map((g) => g.n!)), 0)}${unit}, augstākā ${fmtNum(Math.max(...grades.map((g) => g.n!)), 0)}${unit}. ` : "") +
    (studentAvg != null ? `Tava vidējā ${fmtAvg(studentAvg, scale)}. ` : "") +
    (classAvg != null ? `Klases vidējā ${fmtAvg(classAvg, scale)}.` : "");

  return (
    <figure className={s.figure}>
      <div ref={ref} className={s.plot}>
        {width > 0 && (
          <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={summary}>
            {ticks.map((v) => (
              <g key={v}>
                <line x1={pad.l} x2={width - pad.r} y1={y(v)} y2={y(v)} className={s.grid} />
                <text x={pad.l - 8} y={y(v)} dy="0.32em" textAnchor="end" className={s.axis}>
                  {v}
                </text>
              </g>
            ))}
            {months.map((m, i) =>
              i % every || x(m.t) > width - pad.r - 26 ? null : (
                <text key={m.t} x={x(m.t)} y={H - 6} textAnchor="start" className={s.axis}>
                  {m.label}
                </text>
              ),
            )}
            {classAvg != null && <line x1={pad.l} x2={width - pad.r} y1={y(classAvg)} y2={y(classAvg)} className={s.classLine} />}
            {studentAvg != null && <line x1={pad.l} x2={width - pad.r} y1={y(studentAvg)} y2={y(studentAvg)} className={s.avgLine} />}
            {pts.length > 1 && <polyline points={pts.map((p) => `${p.cx},${p.cy}`).join(" ")} className={s.path} />}
            {pts.map(({ g, cx, cy }) => (
              <g key={g.id} className={s.dot} onClick={() => onPick(g.id)} style={{ color: gradeColor(g.value) }}>
                <title>{`${g.value}, ${dayMonthShort(g.date)}, ${g.lessonType.toLowerCase()}`}</title>
                <circle cx={cx} cy={cy} r={16} className={s.hit} />
                {g.isTest ? <circle cx={cx} cy={cy} r={7} className={s.test} /> : <circle cx={cx} cy={cy} r={4.75} className={s.mark} />}
              </g>
            ))}
          </svg>
        )}
      </div>
      <figcaption className={s.legend}>
        <span className={s.key}>
          <svg width="14" height="14" aria-hidden>
            <circle cx="7" cy="7" r="4.25" className={s.mark} style={{ color: "var(--pencil)" }} />
          </svg>
          atzīme
        </span>
        <span className={s.key}>
          <svg width="18" height="18" aria-hidden>
            <circle cx="9" cy="9" r="6.5" className={s.test} style={{ color: "var(--pencil)" }} />
          </svg>
          pārbaudes darbs
        </span>
        {studentAvg != null && (
          <span className={s.key}>
            <svg width="20" height="10" aria-hidden>
              <line x1="0" x2="20" y1="5" y2="5" className={s.avgLine} />
            </svg>
            tava vidējā {fmtAvg(studentAvg, scale)}
          </span>
        )}
        {classAvg != null && (
          <span className={s.key}>
            <svg width="20" height="10" aria-hidden>
              <line x1="0" x2="20" y1="5" y2="5" className={s.classLine} />
            </svg>
            klases vidējā {fmtAvg(classAvg, scale)}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
