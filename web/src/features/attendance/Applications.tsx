// Absence applications on Kavējumi, for parents: the list, one application, and the form (?apply=1, ?app=<id>).
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { addDays, dayMonth, fullDate, isoDate, parseDate, plural, sameDay, startOfDay, time } from "../../lib/format";
import type { DatePeriod, User } from "../../lib/types";
import { Button, Chevron } from "../../ui/Controls";
import { Row, Ruled } from "../../ui/List";
import { Modal } from "../../ui/Modal";
import { Section } from "../../ui/Page";
import { ErrorState, Loading, Query } from "../../ui/States";
import { check, isUnavailable, lastDay, useApplication, useApplications, useApplicationWrites, useRules, writeError, type Application, type ApplicationRules, type Draft } from "./applicationData";

const period = (p: DatePeriod) => {
  const from = parseDate(p.from);
  const to = parseDate(p.to);
  return sameDay(from, to) ? fullDate(from) : `${dayMonth(from)} – ${dayMonth(to)}`;
};
const days = (p: DatePeriod) => Math.round((startOfDay(parseDate(p.to)).getTime() - startOfDay(parseDate(p.from)).getTime()) / 86_400_000) + 1;

function state(a: Application): string {
  if (a.isCanceled) return "Atsaukts";
  if (a.cateringRequest?.isCateringCanceled && a.cateringRequest.statusType === "Error") return "Ēdināšana nav atteikta";
  return a.isExpired ? "" : "Pieteikts";
}

const List = ({ xs, onOpen }: { xs: Application[]; onOpen: (id: number) => void }) => (
  <Ruled className="-mx-2">
    {xs.map((a) => (
      <Row key={a.id} onClick={() => onOpen(a.id)} trail={<span className="flex items-center gap-2">{state(a)}<Chevron /></span>}>
        <span className={cn("block font-medium", a.isCanceled && "text-muted-foreground line-through")}>{period(a.absencePeriod)}</span>
        <span className="block truncate text-sm text-muted-foreground">{a.reasonText.trim()}</span>
      </Row>
    ))}
  </Ruled>
);

export function Applications({ onOpen }: { onOpen: (id: number) => void }) {
  const q = useApplications();
  const [old, setOld] = useState(false);
  if (isUnavailable(q.error)) return <p className="mb-8 text-muted-foreground">Šī skola kavējumu pieteikumus E-klasē nepieņem. Par kavējumu paziņo klases audzinātājam.</p>;
  const current = q.data?.filter((a) => !a.isExpired) ?? [];
  const past = q.data?.filter((a) => a.isExpired) ?? [];
  return (
    <div className="mb-10">
      <Section
        title="Pieteiktie kavējumi"
        count={current.length || undefined}
        aside={past.length > 0 && <button type="button" className="-my-2 min-h-9 font-semibold text-primary hover:underline pointer-coarse:min-h-11" onClick={() => setOld(true)}>Iepriekšējie ({past.length})</button>}
      >
        <Query q={q} lines={2}>
          {() => (current.length ? <List xs={current} onOpen={onOpen} /> : <p className="py-3 text-muted-foreground">Gaidāmu kavējumu nav.</p>)}
        </Query>
      </Section>
      <Modal open={old} onClose={() => setOld(false)} title="Iepriekšējie pieteikumi">
        <div className="-my-3">
          <List xs={past} onOpen={(id) => (setOld(false), onOpen(id))} />
        </div>
      </Modal>
    </div>
  );
}

// ---- One application ----

export function ApplicationModal({ id, onClose, readOnly }: { id: number | null; onClose: () => void; /** A past year: nothing can be changed. */ readOnly: boolean }) {
  const listed = useApplications().data?.find((a) => a.id === id);
  const q = useApplication(id, listed);
  const { cancel, resendMeals } = useApplicationWrites();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const a = q.data;

  const close = () => {
    setAsking(false);
    setError("");
    onClose();
  };
  const run = async (write: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setError("");
    try {
      await write();
      setAsking(false);
      if (done) toast.success(done);
    } catch (e) {
      setError(writeError(e));
    } finally {
      setBusy(false);
    }
  };
  const canCancel = !!a && !readOnly && !a.isCanceled && !a.isExpired;
  const c = a?.cateringRequest;
  const signed = (s: { authorName: string; timeModified: string }) => `${s.authorName}, ${dayMonth(s.timeModified)}, ${time(s.timeModified)}`;

  return (
    <Modal
      open={id !== null}
      onClose={close}
      size="sm"
      title={a ? period(a.absencePeriod) : "Kavējuma pieteikums"}
      description={a && (a.isCanceled ? "Pieteikums atsaukts." : `Kavējums pieteikts skolai${days(a.absencePeriod) > 1 ? `, ${plural(days(a.absencePeriod), "diena", "dienas")}` : ""}.`)}
      footer={
        canCancel &&
        (asking ? (
          <>
            <p className="basis-full text-sm">Vai tiešām atsaukt? Par to uzzinās skola{c ? " un ēdinātājs" : ""}.</p>
            <Button disabled={busy} onClick={() => setAsking(false)}>Neatsaukt</Button>
            <Button disabled={busy} className="border-destructive text-destructive hover:text-destructive" onClick={() => void run(() => cancel(a.id), "Pieteikums atsaukts")}>
              {busy ? "Atsauc…" : "Atsaukt"}
            </Button>
          </>
        ) : (
          <Button onClick={() => setAsking(true)}>Atsaukt pieteikumu</Button>
        ))
      }
    >
      {q.isPending ? (
        <Loading lines={3} />
      ) : !a ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : (
        <div className="grid gap-4">
          <p className="whitespace-pre-line wrap-anywhere">{a.reasonText.trim()}</p>
          {c && (
            <div>
              <p className="font-semibold">{c.isCateringCanceled ? "Ēdināšana nav vajadzīga" : "Ēdināšana ir vajadzīga"}</p>
              {c.isCateringCanceled && !a.isCanceled && (
                <p className="text-sm text-muted-foreground" role="status">
                  {c.statusType === "New" ? "Gaida ēdinātāja atbildi…" : c.statusType === "Error" ? "Ēdinātājs atteikumu nesaņēma." : c.statusType === "Confirmed" ? "Ēdinātājs atteikumu saņēma." : ""}
                </p>
              )}
              {c.statusType === "Error" && c.isCateringCanceled && c.destinationSystemType === "Riga" && !readOnly && !a.isCanceled && !a.isExpired && (
                <Button className="mt-2" disabled={busy} onClick={() => void run(() => resendMeals(a.id))}>Atteikt vēlreiz</Button>
              )}
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            Pieteica {signed(a.createdBy)}.
            {a.canceledBy && <> Atsauca {signed(a.canceledBy)}.</>}
          </p>
          {asking && c?.isCateringCanceled && c.destinationSystemType === "Riga" && a.absencePeriod.from.slice(0, 10) <= isoDate(new Date()) && <p className="text-sm">Ēdināšanas atteikumu šodienai var atsaukt tikai līdz plkst. 7.00.</p>}
          {error && <Problem>{error}</Problem>}
        </div>
      )}
    </Modal>
  );
}

const Problem = ({ id, children }: { id?: string; children: ReactNode }) => (
  <p id={id} role="alert" className="flex items-start gap-2 text-sm text-destructive">
    <CircleAlert aria-hidden size={16} className="mt-0.5 shrink-0" />
    {children}
  </p>
);

// ---- The form ----

export function ApplyModal({ open, onClose, onDone, u }: { open: boolean; onClose: () => void; onDone: (a: Application | null) => void; u: User }) {
  const rules = useRules(open);
  const form = useId();
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pieteikt kavējumu"
      description={`${u.firstName} ${u.lastName}, ${u.class.name} klase`}
      size="sm"
      footer={
        rules.data && (
          <Button type="submit" form={form} variant="primary" disabled={busy}>
            {busy ? "Piesaka…" : "Pieteikt"}
          </Button>
        )
      }
    >
      {isUnavailable(rules.error) ? (
        <p>Šī skola kavējumu pieteikumus E-klasē nepieņem. Par kavējumu paziņo klases audzinātājam.</p>
      ) : (
        <Query q={rules} lines={5}>
          {(r) => <Form id={form} rules={r} busy={busy} setBusy={setBusy} onDone={onDone} />}
        </Query>
      )}
    </Modal>
  );
}

function Form({ id, rules, busy, setBusy, onDone }: { id: string; rules: ApplicationRules; busy: boolean; setBusy: (b: boolean) => void; onDone: (a: Application | null) => void }) {
  const { apply } = useApplicationWrites();
  const first = rules.validPeriod.from.slice(0, 10);
  const [d, setD] = useState<Draft>({ from: first, to: first, reason: "", meals: null });
  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");
  const bad = tried ? check(d, rules) : {};
  const today = isoDate(new Date());
  const tomorrow = isoDate(addDays(new Date(), 1));

  const patch = (p: Partial<Draft>) => {
    setError("");
    setD({ ...d, ...p });
  };
  /** Moving the first day takes a one-day absence along, and keeps a longer one within what's allowed. */
  const setFrom = (from: string) => {
    if (!from) return patch({ from });
    const max = lastDay(rules, from);
    patch({ from, to: d.to === d.from || d.to < from ? from : d.to > max ? max : d.to });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setTried(true);
    const wrong = Object.keys(check(d, rules));
    if (wrong.length) {
      document.getElementById(`${id}-${wrong[0]}`)?.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      const a = await apply(d, rules);
      toast.success("Kavējums pieteikts");
      onDone(a);
    } catch (err) {
      setError(writeError(err));
    } finally {
      setBusy(false);
    }
  };

  const field = (k: keyof Draft) => ({ id: `${id}-${k}`, "aria-invalid": !!bad[k], "aria-describedby": bad[k] ? `${id}-${k}-bad` : undefined });
  const wrong = (k: keyof Draft) => bad[k] && <Problem id={`${id}-${k}-bad`}>{bad[k]}</Problem>;

  return (
    <form id={id} onSubmit={submit} noValidate className="grid gap-5">
      <div className="grid gap-2">
        <div className="flex gap-2">
          {[
            ["Šodien", today],
            ["Rīt", tomorrow],
          ].map(([label, day]) => (
            <Button key={day} aria-pressed={d.from === day && d.to === day} disabled={day < first || day > rules.validPeriod.to.slice(0, 10)} className="aria-pressed:border-primary aria-pressed:bg-primary/8" onClick={() => patch({ from: day, to: day })}>
              {label}
            </Button>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-2 gap-3 max-[359px]:grid-cols-1">
          <div className="grid content-start gap-2">
            <Label htmlFor={`${id}-from`}>No</Label>
            <Input type="date" className="h-11 md:text-base" min={first} max={rules.validPeriod.to.slice(0, 10)} value={d.from} onChange={(e) => setFrom(e.target.value)} {...field("from")} />
            {wrong("from")}
          </div>
          <div className="grid content-start gap-2">
            <Label htmlFor={`${id}-to`}>Līdz (ieskaitot)</Label>
            <Input type="date" className="h-11 md:text-base" min={d.from || first} max={d.from ? lastDay(rules, d.from) : undefined} value={d.to} onChange={(e) => patch({ to: e.target.value })} {...field("to")} />
            {wrong("to")}
          </div>
        </div>
        {d.from && d.to >= d.from && <p className="text-sm text-muted-foreground">{period({ from: `${d.from}T00:00:00`, to: `${d.to}T00:00:00` })}.</p>}
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-reason`}>Iemesls</Label>
        <Textarea className="min-h-24 md:text-base" placeholder="Piemēram, saaukstējies, paliks mājās" value={d.reason} onChange={(e) => patch({ reason: e.target.value })} {...field("reason")} />
        {wrong("reason")}
      </div>
      {rules.isCateringEnabled && (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Vai šajās dienās vajadzīga ēdināšana skolā?</legend>
          {[
            [false, "Nav vajadzīga"],
            [true, "Ir vajadzīga"],
          ].map(([v, label], i) => (
            <label key={String(v)} className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 ring-1 ring-border hover:bg-accent", d.meals === v && "bg-primary/8 ring-primary")}>
              <input type="radio" name={`${id}-meals`} className="size-4 accent-(--accent)" checked={d.meals === v} onChange={() => patch({ meals: v as boolean })} {...(i === 0 ? field("meals") : {})} />
              {label}
            </label>
          ))}
          {wrong("meals")}
          {rules.isRigaCateringEnabled && d.from <= today && d.meals === false && <p className="text-sm text-muted-foreground">Šodienai ēdināšanu var atteikt tikai līdz plkst. 7.00.</p>}
        </fieldset>
      )}
      {error && <Problem>{error}</Problem>}
    </form>
  );
}
