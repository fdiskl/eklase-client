import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { FEED_NAME, feedLinks, feedsQuery, saveIcs, sendFeed, stopFeed, type FeedKind } from "../../lib/calendar";
import { childScope } from "../../lib/children";
import { plural } from "../../lib/format";
import type { CalEvent } from "../../lib/ics";
import { useDbConsent } from "../../lib/privacy";
import { inTelegram } from "../../lib/telegram";
import { useMedia } from "../../lib/useMedia";
import { Button } from "../../ui/Controls";
import { Modal } from "../../ui/Modal";
import { ErrorState, Loading } from "../../ui/States";
import { ExtLink, LINK } from "./AddEvent";
import { useFeeds, useLessonEvents, useTestEvents } from "./sync";

const TEXT = {
  tests: {
    title: "Pārbaudes darbi tavā kalendārā",
    sync: "Jauni un pārcelti darbi kalendārā nonāks paši, kad atvērsi Noteklasi. Lai tas strādātu, darbu priekšmets, tēma un laiks glabāsies Noteklases serverī, līdz sinhronizāciju izslēgsi.",
    count: (n: number) => plural(n, "darbs", "darbi"),
  },
  lessons: {
    title: "Stundas tavā kalendārā",
    sync: "Šīs un nākamo divu nedēļu stundas, arī izmaiņas tajās, kalendārā nonāks pašas, kad atvērsi Noteklasi. Lai tas strādātu, stundu priekšmets, tēma, kabinets un laiks glabāsies Noteklases serverī, līdz sinhronizāciju izslēgsi.",
    count: (n: number) => plural(n, "stunda", "stundas"),
  },
};

interface Once {
  events: CalEvent[];
  file: string;
}

interface Props {
  kind: FeedKind;
  open: boolean;
  onClose: () => void;
  /** What the one-time file holds; every upcoming test when left out. */
  once?: Once;
  /** A past year has nothing to keep up with, only the file. */
  sync?: boolean;
}

/** Subscribe a calendar to the tests or lessons, or take them once as a file. */
export function CalendarModal({ kind, open, onClose, once, sync = true }: Props) {
  const { decided, calendars } = useDbConsent();
  const canSync = decided && calendars;
  return (
    <Modal open={open} onClose={onClose} title={TEXT[kind].title}>
      <div className="grid gap-8">
        {sync &&
          (canSync ? (
            kind === "tests" ? <SyncTests /> : <SyncLessons />
          ) : (
            <section>
              <h3 className="mb-1.5">Sinhronizēt</h3>
              <p className="text-muted-foreground">
                Kalendāra sinhronizācija serverī ir izslēgta. To vari ieslēgt sadaļā{" "}
                <Link to="/profile#datubaze" onClick={onClose} className="font-medium text-primary underline-offset-4 hover:underline">
                  Profils → Datubāze un sinhronizācija
                </Link>
                .
              </p>
            </section>
          ))}
        {!inTelegram() && (once ? <OnceFile kind={kind} {...once} /> : <OnceTests />)}
      </div>
    </Modal>
  );
}

const SyncTests = () => <Sync kind="tests" events={useTestEvents().events} />;
const SyncLessons = () => <Sync kind="lessons" events={useLessonEvents().events} />;
const OnceTests = () => <OnceFile kind="tests" events={useTestEvents().events ?? []} file="parbaudes-darbi.ics" />;

function OnceFile({ kind, events, file }: Once & { kind: FeedKind }) {
  if (!events.length) return null;
  return (
    <section>
      <h3 className="mb-1.5">Pievienot vienreiz</h3>
      <p className="text-muted-foreground">
        Failā būs {TEXT[kind].count(events.length)}
        {kind === "lessons" && " no atvērtās nedēļas"}. Vēlākas izmaiņas tajā nenonāks.
      </p>
      <Button className="mt-4 pointer-coarse:h-11" onClick={() => saveIcs(events, file)}>
        <Download aria-hidden /> Lejupielādēt .ics
      </Button>
    </section>
  );
}

function Sync({ kind, events }: { kind: FeedKind; events?: CalEvent[] }) {
  const qc = useQueryClient();
  const child = childScope();
  const feeds = useFeeds();
  const [busy, setBusy] = useState(false);
  const run = async (job: () => Promise<string | null>) => {
    setBusy(true);
    try {
      const token = await job();
      // An answer still on its way would put the old state back.
      const { queryKey } = feedsQuery(child);
      await qc.cancelQueries({ queryKey });
      qc.setQueryData(queryKey, (f) => f && { ...f, [kind]: token });
    } catch {
      toast.error("Neizdevās. Mēģini vēlreiz.");
    } finally {
      setBusy(false);
    }
  };
  const token = feeds.data?.[kind];
  return (
    <section>
      <h3 className="mb-1.5">Sinhronizēt</h3>
      {feeds.isPending ? (
        <Loading lines={2} />
      ) : feeds.isError && !feeds.data ? (
        <ErrorState error={feeds.error} retry={() => feeds.refetch()} />
      ) : token ? (
        <Subscribe token={token} kind={kind} busy={busy} onStop={() => void run(() => stopFeed(child, kind))} />
      ) : (
        <>
          <p className="text-muted-foreground">{TEXT[kind].sync}</p>
          <Button variant="primary" className="mt-4 pointer-coarse:h-11" disabled={busy || !events} onClick={() => void run(() => sendFeed(child, kind, events!, true))}>
            Ieslēgt sinhronizāciju
          </Button>
        </>
      )}
    </section>
  );
}

function Subscribe({ token, kind, busy, onStop }: { token: string; kind: FeedKind; busy: boolean; onStop: () => void }) {
  const links = feedLinks(token, FEED_NAME[kind]);
  const touch = useMedia("(pointer: coarse)");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(links.url);
      setCopied(true);
    } catch {
      toast.error("Neizdevās nokopēt. Iezīmē adresi un nokopē pats.");
    }
  };
  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground">Izvēlies kalendāru un apstiprini tajā abonēšanu. Tas jādara tikai vienreiz.</p>
      <div className="flex flex-wrap gap-2">
        <ExtLink href={links.google}>Google</ExtLink>
        <ExtLink href={links.outlook}>Outlook</ExtLink>
        {!inTelegram() && (
          <a href={links.webcal} className={LINK}>
            Apple
          </a>
        )}
      </div>
      {touch && <p className="text-sm">Google kalendāru abonēt var tikai datorā. Pēc tam tas būs redzams arī telefonā.</p>}
      <div>
        <label htmlFor="feed-url" className="mb-1.5 block text-sm font-medium">
          Adrese citam kalendāram
        </label>
        <div className="flex gap-2">
          <Input id="feed-url" readOnly value={links.url} onFocus={(e) => e.target.select()} className="h-10 pointer-coarse:h-11" />
          <Button className="shrink-0 pointer-coarse:h-11" onClick={() => void copy()}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            <span aria-live="polite">{copied ? "Nokopēts" : "Kopēt"}</span>
          </Button>
        </div>
        <p className="mt-1.5 text-sm text-muted-foreground">Nedod to citiem: ar šo adresi {kind === "tests" ? "darbus" : "stundas"} var redzēt bez paroles.</p>
      </div>
      <p className="text-sm text-muted-foreground">
        Jaunumi uz kalendāru aiziet, kad atver Noteklasi, un tur var parādīties pēc vairākām stundām (Google reizēm vajag diennakti). {kind === "tests" && "Google atgādinājumus iestati paša kalendāra iestatījumos."}
      </p>
      <button type="button" disabled={busy} onClick={onStop} className="-mx-2 min-h-11 justify-self-start rounded-lg px-2 text-sm font-semibold text-destructive hover:bg-accent disabled:opacity-50">
        Izslēgt un dzēst no servera
      </button>
    </div>
  );
}
