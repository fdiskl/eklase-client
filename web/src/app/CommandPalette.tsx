// "Meklēt": one search box over pages, subjects, recent mail, upcoming tests and a few actions. Opened from the shell
// (Ctrl/Cmd+K, "/", or a button), lazy loaded; its data comes from the queries the pages already use.
import { useQueryClient } from "@tanstack/react-query";
import { isChild, isParentUser, useChildren } from "../lib/children";
import { useUser } from "../lib/queries";
import { ChildBadge, useSwitchProfile } from "./ChildMenu";
import { BellRing, BookCheck, BookOpen, CalendarArrowDown, CalendarArrowUp, CalendarPlus, CalendarX2, ClipboardCheck, Database, Keyboard, Mail, Moon, NotebookText, Search, Sun, SunMoon } from "lucide-react";
import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { subjectSlug, useJournals } from "../features/grades/data";
import { sender, subjectOf } from "../features/mail/format";
import { useFolderIds, useFolderMessages } from "../features/mail/queries";
import { useSchedule } from "../features/tests/data";
import { addDays, dayMonthShort, isoDate, parseDate, relativeDay, startOfWeek } from "../lib/format";
import { getAppearance, setAppearance } from "../lib/theme";
import { SubjectDot } from "../ui/Card";
import { Loading } from "../ui/States";
import { useDiaryIndex, type DiaryHit } from "./diaryIndex";
import { icons } from "./icons";
import { NAV } from "./nav";
import { preloadRoute } from "./preload";

/** Case and diacritics don't matter: "biologija" finds "Bioloģija". */
const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("lv");

const KIND: Record<string, number> = { page: 0.5, subj: 0.4, act: 0.3, test: 0.2, mail: 0.1, hw: 0.05 };

const wordsOf = (q: string) => plain(q).split(/\s+/).filter(Boolean);
/** Lessons and homework are searched here, not by cmdk: there can be over a thousand. */
const DIARY_MAX = 6;

/**
 * Every word typed has to appear in the item's text (cmdk passes its keywords, label first). Hits in the label beat
 * hits in the extra words, and pages and subjects beat actions, tests and mail on a tie.
 */
const filter = (value: string, search: string, keywords?: string[]) => {
  // Always offered last, whatever is typed.
  if (value === "more:mail") return 0.01;
  const words = wordsOf(search);
  const label = plain(keywords?.[0] ?? "");
  const hay = plain((keywords ?? []).join(" "));
  if (!words.every((w) => hay.includes(w))) return 0;
  const inLabel = words.every((w) => label.includes(w));
  return 1 + (inLabel ? 2 : 0) + (label.startsWith(words[0]) ? 1 : 0) + (KIND[value.split(":")[0]] ?? 0);
};

const WORDS: Record<string, string> = { "/diary": "nedēļa stundu saraksts mājasdarbi", "/mail": "vēstules ziņas", "/grades": "vērtējumi", "/tests": "kontroldarbi", "/attendance": "kavētās stundas", "/news": "aptaujas videotikšanās jaunumi" };

type Page = { label: string; to: string; icon: ReactNode; words?: string };
const PAGES: Page[] = NAV.map((n) => ({ label: n.label, to: n.to, icon: icons[n.icon], words: WORDS[n.to] }));
/** Profile sections: only offered once something is typed. */
const SECTIONS: Page[] = [
  { label: "Profils: izskats", to: "/profile#izskats", icon: <SunMoon aria-hidden />, words: "tēma krāsas režīms tumšais gaišais teksta izmērs" },
  { label: "Profils: īsinājumtaustiņi", to: "/profile#isinajumi", icon: <Keyboard aria-hidden />, words: "tastatūra taustiņi" },
  { label: "Profils: zvani", to: "/profile#zvani", icon: <BellRing aria-hidden />, words: "stundu laiki starpbrīži" },
  { label: "Profils: datubāze un sinhronizācija", to: "/profile#datubaze", icon: <Database aria-hidden />, words: "privatums dati serveris sinhronizācija vidējie kalendārs" },
];

/** What shows before anything is typed, so the list stays short. */
const QUIET = { mail: 4, tests: 3 };

export default function CommandPalette({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [q, setQ] = useState("");
  const searching = q.trim().length > 0;

  const journalsQuery = useJournals();
  const journals = journalsQuery.data ?? [];
  const inbox = useFolderIds("standardType_fmft_inbox");
  const mailQuery = useFolderMessages("standardType_fmft_inbox", inbox.data);
  const mail = mailQuery.data?.pages[0] ?? [];
  const schedule = useSchedule();
  const today = isoDate(new Date());
  const tests = (schedule.data ?? []).filter((t) => t.date >= today);

  // Two letters match nearly everything.
  const long = q.trim().length >= 3;
  const diary = useDiaryIndex(long);
  const sourcesPending = journalsQuery.isPending || inbox.isPending || (!!inbox.data?.length && mailQuery.isPending) || schedule.isPending;
  const indexed = useMemo(() => diary.hits.map((h) => ({ h, hay: plain(`${h.subject} ${h.text}`) })), [diary.hits]);
  const typed = useDeferredValue(q);
  const found = useMemo(() => {
    const words = wordsOf(typed);
    const out: Record<DiaryHit["kind"], DiaryHit[]> = { homework: [], topic: [] };
    if (typed.trim().length < 3) return out;
    for (const { h, hay } of indexed) if (out[h.kind].length < DIARY_MAX && words.every((w) => hay.includes(w))) out[h.kind].push(h);
    return out;
  }, [indexed, typed]);

  const user = useUser().data;
  const others = useChildren().children.filter((p) => user && !isChild(p, user));
  const { go: switchTo } = useSwitchProfile();

  const run = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const go = (to: string) =>
    run(() => {
      preloadRoute(qc, to.split(/[?#]/)[0]);
      navigate(to);
    });

  // The diary keeps its week in ?week=; from any other page, step from the current week.
  const week = (step: number) =>
    run(() => {
      const cur = pathname.startsWith("/diary") ? new URLSearchParams(search).get("week") : null;
      const next = addDays(startOfWeek(cur ? parseDate(cur) : new Date()), step * 7);
      navigate(isoDate(next) === isoDate(startOfWeek(new Date())) ? "/diary" : `/diary?week=${isoDate(next)}`);
    });
  const theme = (id: string) => run(() => setAppearance({ theme: id }));

  const item = (value: string, label: string, onSelect: () => void, icon: ReactNode, extra = "", hint?: string) => (
    <CommandItem key={value} value={value} keywords={[label, extra]} onSelect={onSelect} className="min-h-11 gap-3 rounded-md px-3 text-[0.9375rem]">
      <span className="grid size-5 shrink-0 place-items-center text-muted-foreground [&_svg]:size-5">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {hint && <span className="max-w-[40%] shrink-0 truncate text-sm text-muted-foreground">{hint}</span>}
    </CommandItem>
  );

  const a = getAppearance();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="top-[max(0.75rem,8dvh)] flex max-h-[min(34rem,calc(100dvh-1.5rem))] translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl bg-card p-0 sm:max-w-[600px]"
      >
        <DialogTitle className="sr-only">Meklēt</DialogTitle>
        <DialogDescription className="sr-only">Lapas, mācību priekšmeti, vēstules, mājasdarbi, stundu tēmas, pārbaudes darbi un darbības</DialogDescription>
        <Command label="Meklēt" filter={filter} loop className="min-h-0 bg-card **:data-[slot=command-input-wrapper]:h-14 **:data-[slot=command-input-wrapper]:gap-3 **:data-[slot=command-input-wrapper]:px-4">
          <CommandInput value={q} onValueChange={setQ} placeholder="Meklēt mājasdarbus, tēmas, vēstules" className="h-12 text-base" />
          <CommandList label="Rezultāti" className="max-h-none flex-1 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <CommandEmpty className="py-10 text-center text-sm text-muted-foreground">{sourcesPending ? <Loading lines={2} /> : long && diary.pending ? "Meklē dienasgrāmatā…" : "Nekas netika atrasts."}</CommandEmpty>

            <Group title="Lapas">{(searching ? [...PAGES, ...SECTIONS] : PAGES).map((p) => item(`page:${p.to}`, p.label, go(p.to), p.icon, p.words))}</Group>

            {journals.length > 0 && (
              <Group title="Priekšmeti">
                {journals.map((j) =>
                  item(`subj:${j.journalId.disciplineId}`, j.name, go(`/grades?s=${subjectSlug(j)}`), <SubjectDot name={j.name} size={12} />, (j.journalTeachers ?? []).map((t) => `${t.firstName} ${t.lastName}`).join(" ")),
                )}
              </Group>
            )}

            {tests.length > 0 && (
              <Group title="Gaidāmie pārbaudes darbi">
                {tests.slice(0, searching ? 20 : QUIET.tests).map((t) =>
                  item(`test:${t.key}`, t.subject, go(`/tests?test=${encodeURIComponent(t.key)}`), <ClipboardCheck aria-hidden />, `pārbaudes darbs ${t.date}`, relativeDay(t.date)),
                )}
              </Group>
            )}

            {mail.length > 0 && (
              <Group title="Pasts">
                {mail.slice(0, searching ? 20 : QUIET.mail).map((m) => item(`mail:${m.id}`, subjectOf(m), go(`/mail/${m.id}`), <Mail aria-hidden />, sender(m).name, sender(m).name))}
              </Group>
            )}

            {(["homework", "topic"] as const).map(
              (kind) =>
                long &&
                found[kind].length > 0 && (
                  <Group key={kind} title={kind === "homework" ? "Mājasdarbi" : "Stundu tēmas"}>
                    {found[kind].map((h) =>
                      item(h.key, h.text, go(h.to), kind === "homework" ? <BookCheck aria-hidden /> : <NotebookText aria-hidden />, h.subject, `${dayMonthShort(h.date)}, ${h.subject}`),
                    )}
                  </Group>
                ),
            )}
            {others.length > 0 && (
              <Group title="Bērni">
                {others.map((p) =>
                  item(`child:${p.identity.profileId}-${p.identity.classId}`, `${p.user.firstName} ${p.user.lastName}`, run(() => void switchTo(p.identity)), <ChildBadge first={p.user.firstName} last={p.user.lastName} className="size-6 text-[10px]" />, `bērns pārslēgt ${p.user.schoolName}`, p.user.className),
                )}
              </Group>
            )}

            <Group title="Darbības">
              {user && isParentUser(user) && !user.isArchived && item("act:apply", "Pieteikt kavējumu", go("/attendance?apply=1"), <CalendarX2 aria-hidden />, "slims neierašanās prombūtne attaisnojums")}
              {item("act:week.next", "Nākamā nedēļa", week(1), <CalendarArrowDown aria-hidden />, "dienasgrāmata")}
              {item("act:week.prev", "Iepriekšējā nedēļa", week(-1), <CalendarArrowUp aria-hidden />, "dienasgrāmata")}
              {item("act:week.now", "Šīs nedēļas dienasgrāmata", go("/diary"), <BookOpen aria-hidden />, "šodiena")}
              {user && !user.isArchived && item("act:calendar", "Pārbaudes darbi manā kalendārā", go("/tests?calendar=1"), <CalendarPlus aria-hidden />, "google outlook apple sinhronizēt ics")}
              {item("act:light", "Gaišā tēma", theme(a.light), <Sun aria-hidden />, "izskats režīms")}
              {item("act:dark", "Tumšā tēma", theme(a.dark), <Moon aria-hidden />, "izskats režīms nakts")}
              {item("act:auto", "Tēma pēc sistēmas", theme("auto"), <SunMoon aria-hidden />, "izskats režīms automātiski")}
            </Group>
            {long && <Group title="Vairāk">{item("more:mail", `Meklēt „${q.trim()}” visās vēstulēs`, go(`/mail?q=${encodeURIComponent(q.trim())}`), <Search aria-hidden />)}</Group>}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <CommandGroup heading={title} className="p-0 pb-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3">
      {children}
    </CommandGroup>
  );
}
