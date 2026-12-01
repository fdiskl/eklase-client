// "Zvanu laiki": the user's bell schedule, kept on this device (E-klase doesn't provide lesson times).
import { useEffect, useState } from "react";
import { bells, DEFAULT_BELLS, lessonNow, useBells, type BellSchedule } from "../../lib/local";
import { Card } from "../../ui/Card";
import { Button } from "../../ui/Controls";
import s from "./Profile.module.css";

const LESSONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
type Draft = Record<number, [string, string]>;

const complete = (t: [string, string] | undefined): t is [string, string] => !!t && !!t[0] && !!t[1] && t[0] < t[1];

/** Only complete, valid rows are saved; half-typed rows stay in the form. */
function toSchedule(d: Draft): BellSchedule {
  const out: BellSchedule = {};
  for (const n of LESSONS) if (complete(d[n])) out[n] = d[n];
  return out;
}

function nowLine(b: BellSchedule): string | null {
  const st = lessonNow(b);
  if (!st) return null;
  if (st.current) return `Tagad notiek ${st.current}. stunda, vēl ${st.minutesLeft} min.`;
  if (st.next) return `Nākamā ir ${st.next}. stunda${st.minutesLeft !== null && st.minutesLeft < 180 ? ` pēc ${st.minutesLeft} min` : ""}.`;
  return "Šodienas stundas ir beigušās.";
}

export function Bells() {
  const saved = useBells();
  const [draft, setDraft] = useState<Draft>(() => ({ ...saved }));
  // Keep the form in step when the schedule changes elsewhere (another tab, the buttons below).
  useEffect(() => {
    setDraft((d) => {
      const merged: Draft = { ...saved };
      for (const n of LESSONS) if (d[n] && !complete(d[n]) && !saved[n]) merged[n] = d[n];
      return merged;
    });
  }, [saved]);

  const change = (n: number, i: 0 | 1, v: string) => {
    const row: [string, string] = [...(draft[n] ?? ["", ""])] as [string, string];
    row[i] = v;
    const next = { ...draft, [n]: row };
    if (!row[0] && !row[1]) delete next[n];
    setDraft(next);
    bells.set(toSchedule(next));
  };

  const count = Object.keys(saved).length;
  const line = nowLine(saved);

  return (
    <div id="zvani" className={s.anchor}>
    <Card title="Zvanu laiki">
      <p className={s.lead}>
        E-klase stundu laikus nerāda. Ievadi savas skolas zvanu laikus, un lietotne varēs rādīt, kura stunda notiek tagad un kura būs
        nākamā.
      </p>
      <div className={s.bellActions}>
        <Button onClick={() => (bells.set(DEFAULT_BELLS), setDraft({ ...DEFAULT_BELLS }))}>Lietot parasto grafiku</Button>
        <Button onClick={() => (bells.set({}), setDraft({}))} disabled={!count && !Object.keys(draft).length}>
          Notīrīt
        </Button>
      </div>
      <p className={s.note}>Parastais grafiks ir tipiski 40 minūšu stundu laiki — salīdzini tos ar savas skolas zvanu sarakstu.</p>

      <table className={s.bells}>
        <caption className="visually-hidden">Stundu sākuma un beigu laiki</caption>
        <thead>
          <tr>
            <th scope="col">Nr.</th>
            <th scope="col">Sākas</th>
            <th scope="col" aria-hidden />
            <th scope="col">Beidzas</th>
          </tr>
        </thead>
        <tbody>
          {LESSONS.map((n) => {
            const row = draft[n] ?? ["", ""];
            const bad = !!row[0] && !!row[1] && row[0] >= row[1];
            const half = !bad && !!row[0] !== !!row[1];
            const msgId = `bell-msg-${n}`;
            return (
              <tr key={n} className={bad ? s.bellBad : undefined}>
                <th scope="row" className={s.bellNum}>
                  {n}.
                </th>
                <td>
                  <input
                    type="time"
                    className={s.time}
                    value={row[0]}
                    onChange={(e) => change(n, 0, e.target.value)}
                    aria-label={`${n}. stunda sākas`}
                    aria-invalid={bad || undefined}
                    aria-describedby={bad || half ? msgId : undefined}
                  />
                </td>
                <td className={s.dash} aria-hidden>
                  –
                </td>
                <td>
                  <input
                    type="time"
                    className={s.time}
                    value={row[1]}
                    onChange={(e) => change(n, 1, e.target.value)}
                    aria-label={`${n}. stunda beidzas`}
                    aria-invalid={bad || undefined}
                    aria-describedby={bad || half ? msgId : undefined}
                  />
                  {(bad || half) && (
                    <span id={msgId} className={s.bellMsg}>
                      {bad ? "Beigām jābūt pēc sākuma." : "Ievadi abus laikus."}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <p className={s.status} role="status">
        {count ? `Saglabāts šajā ierīcē: ${count} ${count === 1 ? "stunda" : "stundas"}.` : "Zvanu laiki nav iestatīti."}
        {line && <> {line}</>}
      </p>
      <p className={s.note}>Laiki glabājas tikai šajā ierīcē un pārlūkā; E-klasē nekas netiek mainīts.</p>
    </Card>
    </div>
  );
}
