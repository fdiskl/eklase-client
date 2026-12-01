import { useEffect, useState, type FormEvent } from "react";
import { AuthError, ek, login, logout, type DiaryDay, type Evaluation, type User } from "./api";

const stripHtml = (s = "") => s.replace(/<[^>]*>/g, "").trim();
const fmtDate = (s: string) => new Date(s).toLocaleDateString("lv-LV", { weekday: "short", day: "numeric", month: "short" });

function weekRange() {
  const d = new Date();
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  return { from: iso(monday), to: iso(sunday) };
}

interface Data {
  user: User;
  grades: Evaluation[];
  diary: DiaryDay[];
}

export default function App() {
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "login" | "ready">("loading");
  const [error, setError] = useState("");

  async function load() {
    setState("loading");
    try {
      const [user, summary, diary] = await Promise.all([
        ek<User>("/user"),
        ek<{ evaluations: Evaluation[] }>("/evaluations/summary"),
        ek<DiaryDay[]>("/diary", weekRange()),
      ]);
      setData({ user, grades: summary.evaluations ?? [], diary: diary ?? [] });
      setState("ready");
    } catch (e) {
      if (!(e instanceof AuthError)) setError((e as Error).message);
      setState("login");
    }
  }

  useEffect(() => void load(), []);

  if (state === "loading") return <main className="center">Ielādē…</main>;
  if (state === "login" || !data) return <LoginForm error={error} onLoggedIn={() => { setError(""); load(); }} />;

  const { user, grades, diary } = data;
  return (
    <main>
      <header>
        <div>
          <h1>{user.firstName} {user.lastName}</h1>
          <p className="muted">{user.school.name.trim()} · {user.class.name} · {user.studyYear.name}</p>
        </div>
        <button onClick={async () => { await logout(); setData(null); setState("login"); }}>Iziet</button>
      </header>

      <section>
        <h2>Jaunākās atzīmes</h2>
        {grades.length === 0 ? <p className="muted">Nav atzīmju.</p> : (
          <table>
            <tbody>
              {grades.slice(0, 10).map((g) => (
                <tr key={g.id}>
                  <td className="grade">{g.value}</td>
                  <td>{g.disciplineName}</td>
                  <td className="muted">{g.lesson.type.name}</td>
                  <td className="muted">{fmtDate(g.lesson.date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h2>Šīs nedēļas dienasgrāmata</h2>
        {diary.filter((d) => d.lessons?.length).map((day) => (
          <div key={day.date} className="day">
            <h3>{fmtDate(day.date)}</h3>
            <ol>
              {day.lessons.map((l, i) => (
                <li key={i}>
                  <b>{l.lessonNumber}. {l.classJournalName}</b>{l.roomNumber && <span className="muted"> · {l.roomNumber}</span>}
                  {l.lessonSubjects.map((s, j) => <div key={j} className="muted">{stripHtml(s.value?.text)}</div>)}
                  {l.homeTasks.map((h, j) => h.task?.text && <div key={j} className="hw">📝 {stripHtml(h.task.text)}</div>)}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>

      <details>
        <summary>Raw JSON</summary>
        <pre>{JSON.stringify(data, null, 2)}</pre>
      </details>
    </main>
  );
}

function LoginForm({ error, onLoggedIn }: { error: string; onLoggedIn: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(error);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await login(username, password);
      onLoggedIn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="center">
      <form onSubmit={submit} className="login">
        <h1>E-klase</h1>
        <input placeholder="Lietotājvārds" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
        <input placeholder="Parole" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button disabled={busy}>{busy ? "Pieslēdzas…" : "Pieslēgties"}</button>
        {err && <p className="error">{err}</p>}
      </form>
    </main>
  );
}
