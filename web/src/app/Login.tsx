import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { login } from "../lib/api";
import { BrandMark } from "./Shell";

/** Squared exercise-book paper behind the form. */
const PAPER = { backgroundImage: "linear-gradient(var(--rule) 1px, transparent 1px), linear-gradient(90deg, var(--rule) 1px, transparent 1px)", backgroundSize: "var(--grid-size) var(--grid-size)" };

export function Login() {
  const qc = useQueryClient();
  const id = useId();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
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

  const invalid = { "aria-invalid": !!error, "aria-describedby": error ? `${id}-error` : undefined };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-8" style={PAPER}>
      <main className="w-full max-w-[408px] rounded-2xl border bg-card p-6 shadow-(--shadow-pop) min-[480px]:p-8">
        <BrandMark className="size-11 rounded-xl text-2xl" />
        <h1 className="mt-5">Dienasgrāmata</h1>
        <p className="mt-2 text-muted-foreground">Stundas, atzīmes, mājasdarbi un pasts <span className="whitespace-nowrap">no E-klases.</span></p>

        <form onSubmit={submit} className="mt-7 grid gap-5" noValidate>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-user`}>Lietotājvārds</Label>
            <Input id={`${id}-user`} className="h-11 md:text-base" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} {...invalid} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-pass`}>Parole</Label>
            <div className="relative">
              <Input id={`${id}-pass`} className="h-11 pr-12 md:text-base" type={shown ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} {...invalid} />
              <Button variant="ghost" size="icon" type="button" className="absolute inset-y-0 right-0 h-11 w-11 text-muted-foreground" aria-label="Rādīt paroli" aria-pressed={shown} onClick={() => setShown(!shown)}>
                {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              </Button>
            </div>
          </div>
          {error && (
            <p id={`${id}-error`} className="flex items-start gap-2 text-sm text-destructive" role="alert">
              <CircleAlert aria-hidden size={16} className="mt-0.5 shrink-0" />
              {error}
            </p>
          )}
          <Button type="submit" size="lg" disabled={busy} className="h-11 text-base">
            {busy ? "Pieslēdzas…" : "Pieslēgties"}
          </Button>
        </form>

        <Button variant="link" className="mt-4 h-11 px-0 text-muted-foreground" aria-expanded={help} aria-controls={`${id}-help`} onClick={() => setHelp(!help)}>
          Neizdodas pieslēgties?
        </Button>
        <div id={`${id}-help`} hidden={!help}>
          <div className="grid gap-3 rounded-lg bg-muted p-4 text-sm">
            <p>Lietotājvārds ir tas pats, ko izmanto e-klase.lv. Skolēniem un vecākiem tas parasti ir skolēna personas kods (xxxxxx-xxxxx).</p>
            <p>
              Jaunu paroli var saņemt, nosūtot SMS <b>EK xxxxxx-xxxxx</b> uz <b>1800</b> no telefona, kas reģistrēts E-klasē.
            </p>
          </div>
        </div>
        <p className="mt-4 border-t pt-4 text-xs text-muted-foreground">Neoficiāls E-klases klients. Parole tiek nosūtīta tikai uz auth.e-klase.lv.</p>
      </main>
    </div>
  );
}
