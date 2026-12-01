import { useLayoutEffect, useRef, useState } from "react";
import { dayMonthShort, fmtNum, parseDate } from "../../lib/format";
import type { GradeEntry, Scale } from "./data";
import { fmtAvg, scaleMax } from "./format";
import s from "./Chart.module.css";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const MONTHS = ["janv.", "febr.", "marts", "apr.", "maijs", "jūn.", "jūl.", "aug.", "sept.", "okt.", "nov.", "dec."];
const ts = (iso: string) => parseDate(iso.length === 10 ? `${iso}T00:00:00` : iso).getTime();

interface Props {
  grades: GradeEntry[];
  scale: Exclude<Scale, "other">;
  from: string;
  to: string;
  studentAvg: number | null;
  classAvg: number | null;
  onPick: (id: number) => void;
}

/** Dot chart of one grading scale over the period. Each grade is a red dot (tests ringed); averages are reference lines. */
export function GradeChart({ grades, scale, from, to, studentAvg, classAvg, onPick }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const H = 180;
  const pad = { l: 30, r: 12, t: 12, b: 26 };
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

  // Month starts inside the range for x labels; thin them out on narrow screens.
  const months: { t: number; label: string }[] = [];
  const d = new Date(t0);
  d.setDate(1);
  if (d.getTime() < t0) d.setMonth(d.getMonth() + 1);
  while (d.getTime() <= t1) {
    months.push({ t: d.getTime(), label: MONTHS[d.getMonth()] });
    d.setMonth(d.getMonth() + 1);
  }
  const every = iw / Math.max(1, months.length) < 44 ? 2 : 1;

  const pts = grades.map((g) => ({ g, cx: x(ts(g.date)), cy: y(g.n!) }));
  const unit = scale === "percent" ? "%" : "";
  const summary =
    `${grades.length} ${scale === "percent" ? "procentu vērtējumi" : "atzīmes"} no ${dayMonthShort(from)}. ` +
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
              <g key={g.id} className={s.dot} onClick={() => onPick(g.id)}>
                <title>{`${g.value}, ${dayMonthShort(g.date)}, ${g.lessonType.toLowerCase()}`}</title>
                <circle cx={cx} cy={cy} r={14} className={s.hit} />
                {g.isTest && <circle cx={cx} cy={cy} r={8.5} className={s.ring} />}
                <circle cx={cx} cy={cy} r={4.5} className={s.mark} />
              </g>
            ))}
          </svg>
        )}
      </div>
      <figcaption className={s.legend}>
        <span className={s.key}>
          <svg width="14" height="14" aria-hidden>
            <circle cx="7" cy="7" r="4.5" className={s.mark} />
          </svg>
          atzīme
        </span>
        <span className={s.key}>
          <svg width="18" height="18" aria-hidden>
            <circle cx="9" cy="9" r="7.5" className={s.ring} />
            <circle cx="9" cy="9" r="4" className={s.mark} />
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
