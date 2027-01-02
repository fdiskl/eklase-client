import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Eye, EyeOff, Globe } from "lucide-react";
import { Suspense, useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { login } from "../lib/api";
import { isLandingDisabled } from "../lib/config";
import { getLoginOnly, useLoginOnly } from "../lib/loginPrefs";
import { preloadable } from "../lib/preloadable";
import { inTelegram } from "../lib/telegram";
import { PRIVACY, TERMS } from "./legalLinks";
import { APP_NAME, BrandMark } from "./Shell";

// Browsers get the landing page with the form in it unless disabled (VITE_DISABLE_LANDING / DISABLE_LANDING) or the
// user chose the sign-in page alone (Profile › Pielāgošana, synced pref `ek.loginOnly`); Telegram opens straight to the
// form and only downloads the rest if the landing page is opened from there.
// main.tsx starts the download at startup (preloadLanding), while /user is checked, so a signed-out reload doesn't show
// the bare form first and then swap in the landing page.
const Landing = preloadable(() => import("./Landing").then((m) => m.default));
const showBareLogin = () => inTelegram() || isLandingDisabled() || getLoginOnly();
export const preloadLanding = () => void (!showBareLogin() && Landing.preload().catch(() => {}));

/** Squared exercise-book paper behind the form. */
export const PAPER = { backgroundImage: "linear-gradient(var(--rule) 1px, transparent 1px), linear-gradient(90deg, var(--rule) 1px, transparent 1px)", backgroundSize: "var(--grid-size) var(--grid-size)" };

/** The username field's id, so the landing page can jump to it. */
export const LOGIN_FIELD = "login-user";

export function Login() {
  const loginOnly = useLoginOnly();
  const [openedLanding, setOpenedLanding] = useState(false);
  const bare = inTelegram() || isLandingDisabled() || loginOnly;
  if (bare && !openedLanding)
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-8 flat:py-4" style={PAPER}>
        <LoginCard onOpenLanding={isLandingDisabled() ? undefined : () => setOpenedLanding(true)} />
      </div>
    );
  return (
    // Still downloading (a slow network): the bare page, never the form that would then be swapped out.
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <Landing form={<LoginCard inLanding />} />
    </Suspense>
  );
}

/** The sign-in form. On the landing page the page itself carries the name, so the card only asks to sign in. */
function LoginCard({ inLanding, onOpenLanding }: { inLanding?: boolean; onOpenLanding?: () => void }) {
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
      if (await login(username.trim(), password)) return;
      await qc.resetQueries();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const invalid = { "aria-invalid": !!error, "aria-describedby": error ? `${id}-error` : undefined };

  return (
    <main className={cn("w-full max-w-[408px] rounded-2xl border bg-card p-6 shadow-(--shadow-pop) min-[480px]:p-8 flat:max-w-[560px] flat:p-5", inLanding && "max-w-none")}>
      {inLanding ? (
        <>
          <h2 className="text-[length:var(--t-lg)]">Pieslēdzies</h2>
          <p className="mt-1.5 text-muted-foreground">Ar to pašu lietotājvārdu un paroli kā <span className="whitespace-nowrap">e-klase.lv</span>.</p>
        </>
      ) : (
        <>
          <BrandMark className="size-11 rounded-xl text-2xl flat:hidden" />
          <h1 className="mt-5 flat:mt-0">{APP_NAME}</h1>
          <p className="mt-2 text-muted-foreground flat:mt-1">Stundas, atzīmes, mājasdarbi un pasts <span className="whitespace-nowrap">no E-klases.</span></p>
        </>
      )}

      <form onSubmit={submit} className={cn("grid gap-5", inLanding ? "mt-6" : "mt-7 flat:mt-4 flat:grid-cols-2 flat:gap-4 flat:[&>button]:col-span-2 flat:[&>p]:col-span-2")} noValidate>
        <div className="grid gap-2">
          <Label htmlFor={LOGIN_FIELD}>Lietotājvārds</Label>
          <Input id={LOGIN_FIELD} className="h-11 md:text-base" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} {...invalid} />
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
      {onOpenLanding && (
        <Button type="button" variant="outline" size="lg" className="mt-4 h-11 w-full text-base" onClick={onOpenLanding}>
          <Globe aria-hidden />
          Atvērt sākumlapu
        </Button>
      )}
      <p className="mt-4 border-t pt-4 text-xs text-muted-foreground">
        Neoficiāls E-klases klients. Parole tiek nosūtīta tikai uz auth.e-klase.lv. Pieslēdzoties tu piekrīti{" "}
        <a href={TERMS} className="underline underline-offset-2 hover:text-foreground">lietošanas noteikumiem</a> un{" "}
        <a href={PRIVACY} className="underline underline-offset-2 hover:text-foreground">privātuma politikai</a>.
      </p>
    </main>
  );
}
