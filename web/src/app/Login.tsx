import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { login } from "../lib/api";
import { Button } from "../ui/Controls";
import s from "./Login.module.css";

export function Login() {
  const qc = useQueryClient();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [help, setHelp] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Ievadi lietotājvārdu un paroli.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await login(username.trim(), password);
      await qc.resetQueries();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className={s.wrap}>
      <main className={s.page}>
        <div className={s.brand}>
          <span className={s.mark} aria-hidden>
            e
          </span>
          <h1>Dienasgrāmata</h1>
        </div>
        <p className={s.lede}>Stundas, atzīmes, mājasdarbi un pasts no E-klases.</p>

        <form onSubmit={submit} className={s.form} noValidate>
          <label className={s.field}>
            <span>Lietotājvārds</span>
            <input autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} aria-invalid={!!error} />
          </label>
          <label className={s.field}>
            <span>Parole</span>
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!error} />
          </label>
          {error && (
            <p className={s.error} role="alert">
              {error}
            </p>
          )}
          <Button variant="primary" type="submit" disabled={busy} className={s.submit}>
            {busy ? "Pieslēdzas…" : "Pieslēgties"}
          </Button>
        </form>

        <button type="button" className={s.helpToggle} aria-expanded={help} onClick={() => setHelp(!help)}>
          Neizdodas pieslēgties?
        </button>
        {help && (
          <div className={s.help}>
            <p>
              Lietotājvārds ir tas pats, ko izmanto e-klase.lv. Skolēniem un vecākiem tas parasti ir skolēna personas kods (xxxxxx-xxxxx).
            </p>
            <p>
              Jaunu paroli var saņemt, nosūtot SMS <b>EK xxxxxx-xxxxx</b> uz <b>1800</b> no telefona, kas reģistrēts E-klasē.
            </p>
          </div>
        )}
      </main>
      <p className={s.foot}>Neoficiāls E-klases klients. Parole tiek nosūtīta tikai uz auth.e-klase.lv.</p>
    </div>
  );
}
