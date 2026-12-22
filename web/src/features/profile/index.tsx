import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Baby, Bell, CalendarRange, Check, EllipsisVertical, ExternalLink, Home, Link2, LogOut, Pin, Scale } from "lucide-react";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useSwitchProfile, ChildBadge, ChildFacts } from "../../app/ChildMenu";
import { ek, getProfile, logout } from "../../lib/api";
import { currentChildren, isChild, isParentUser, profilesQuery, sameIdentity } from "../../lib/children";
import { parseDate } from "../../lib/format";
import { useUser } from "../../lib/queries";
import type { User } from "../../lib/types";
import { Modal } from "../../ui/Modal";
import { Page } from "../../ui/Page";
import { Empty, Query } from "../../ui/States";
import { InstallSetting } from "./Install";
import { BellsSetting } from "./Bells";
import { AppearanceSetting } from "./Appearance";
import { ColorsSetting } from "./Colors";
import { MeSetting } from "./Me";
import { MenuSetting } from "./Menu";
import { useMe } from "../../lib/me";
import { Avatar } from "../../ui/Avatar";
import { Group, SettingRow, SwitchRow } from "./Settings";
import { setShowPlainAvg, useShowPlainAvg } from "../grades/prefs";
import { ShortcutsSetting } from "./Shortcuts";
import { useMedia } from "../../lib/useMedia";
import { addToHome, isPinned, onHome, togglePin, usePinned } from "./pins";
import { useLayout } from "../today/layout/store";
import { toast } from "sonner";
import type { Link, Links, NotificationSettings, ProfilesByYear, YearProfile } from "./types";

/** "30.07.2027." */
const numDate = (x: string) => {
  const d = parseDate(x);
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}.`;
};

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** The open setting lives in the URL hash: /profile#zvani opens the bell times. */
function useHashModal() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  return (id: string) => ({
    open: hash === `#${id}`,
    onOpen: () => navigate({ hash: id }),
    onClose: () => navigate({ hash: "" }, { replace: true }),
  });
}

export default function Profile() {
  const user = useUser();
  const modal = useHashModal();
  // Keyboard shortcuts only matter where there's a keyboard (a fine pointer is the closest signal).
  const keyboard = useMedia("(any-pointer: fine)");
  const showPlain = useShowPlainAvg();
  return (
    <Page title="Profils">
      <Query q={user}>
        {(u) => (
          <>
            <Identity u={u} />
            <PinnedLinks />
            <div className="grid items-start gap-x-10 gap-y-8 min-[1100px]:grid-cols-2">
              <div className="grid gap-8">
                <Group title="Pielāgošana">
                  <AppearanceSetting {...modal("izskats")} />
                  <MenuSetting {...modal("izvelne")} />
                  <ColorsSetting {...modal("krasas")} />
                  <MeSetting u={u} {...modal("vards")} />
                </Group>
                <Group title="Iestatījumi">
                  {isParentUser(u) && <ChildSetting u={u} {...modal("berns")} />}
                  <YearSetting u={u} {...modal("gads")} />
                  <BellsSetting {...modal("zvani")} />
                  <SwitchRow icon={Scale} label="Parastā vidējā" hint="Atzīmēs līdzās svērtajai rādīt arī parasto vidējo (visas atzīmes ar vienādu svaru)." checked={showPlain} onChange={setShowPlainAvg} />
                  {keyboard && <ShortcutsSetting {...modal("isinajumi")} />}
                </Group>
                <Account u={u} notifications={modal("pazinojumi")} />
              </div>
              <div className="grid gap-8">
                <InstallSetting {...modal("instalet")} />
                <LinksGroup {...modal("saites")} />
                <About />
              </div>
            </div>
          </>
        )}
      </Query>
    </Page>
  );
}

type ModalState = { open: boolean; onOpen: () => void; onClose: () => void };

function Identity({ u }: { u: User }) {
  const nick = useMe().name.trim();
  const full = `${u.firstName} ${u.lastName}`;
  // The name is the child's, the role the parent's own.
  if (isParentUser(u))
    return (
      <div className="mb-8 flex items-center gap-4">
        <ChildBadge first={u.firstName} last={u.lastName} className="size-16 text-xl font-bold" />
        <div className="min-w-0">
          <h2 className="text-xl font-bold wrap-anywhere">{full}</h2>
          <p>
            {u.class.name} klase, {u.school.name.trim()}
          </p>
          <p className="text-sm text-muted-foreground">Tava loma E-klasē: {u.personTypeName}</p>
        </div>
      </div>
    );
  return (
    <div className="mb-8 flex items-center gap-4">
      <Avatar first={u.firstName} last={u.lastName} className="size-16 bg-primary/8 text-xl font-bold text-primary" emojiClass="text-4xl" />
      <div className="min-w-0">
        <h2 className="text-xl font-bold wrap-anywhere">{nick || full}</h2>
        {nick && <p>{full}</p>}
        <p>
          {cap(u.personTypeName)}, {u.class.name}
        </p>
        <p className="text-sm text-muted-foreground">{u.school.name.trim()}</p>
      </div>
    </div>
  );
}

// ---- Children (parents) ----

function ChildSetting({ u, open, onOpen, onClose }: { u: User } & ModalState) {
  const { go, busy } = useSwitchProfile();
  const q = useQuery(profilesQuery);
  return (
    <>
      <SettingRow icon={Baby} label="Bērns" value={`${u.firstName}, ${u.class.name}`} onClick={onOpen} />
      <Modal open={open} onClose={onClose} title="Bērns" description="Kura bērna atzīmes, dienasgrāmatu, kavējumus un pastu rādīt." size="sm">
        <Query q={q} lines={3}>
          {(data) => (
            <ul className="-mx-3 -my-3" aria-label="Bērni">
              {currentChildren(data).map((p) => {
                const on = isChild(p, u);
                return (
                  <li key={`${p.identity.profileId}-${p.identity.classId}`}>
                    <button type="button" className={cn("flex min-h-16 w-full items-center gap-3 rounded-md px-3 py-2 text-left disabled:opacity-60", on ? "bg-primary/8" : "hover:bg-accent")} disabled={busy} aria-pressed={on} onClick={() => (!on || u.isArchived) && void go(p.identity)}>
                      <ChildBadge first={p.user.firstName} last={p.user.lastName} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">
                          {p.user.firstName} {p.user.lastName}
                        </span>
                        <ChildFacts p={p} mail={!on} />
                      </span>
                      {on && <Check aria-hidden size={20} className="shrink-0 text-primary" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Query>
      </Modal>
    </>
  );
}

// ---- Study-year switcher ----

/** One selectable profile: a study year at one school (a year can have several, e.g. two active schools). */
type Row = { year: ProfilesByYear["studyYears"] extends (infer Y)[] | null ? Y : never; p: YearProfile };

function YearSetting({ u, open, onOpen, onClose }: { u: User } & ModalState) {
  const { go, busy } = useSwitchProfile();
  const q = useQuery(profilesQuery);
  const selected = getProfile();
  const rowsOf = (data: ProfilesByYear): Row[] => (data.studyYears ?? []).flatMap((y) => (y.profiles ?? []).filter((p) => !isParentUser(u) || isChild(p, u)).map((p) => ({ year: y, p })));

  // Always store an explicit identity: "the current profile" is ambiguous with several active schools.
  const choose = (p: YearProfile) => {
    void go(p.identity);
  };

  return (
    <>
      <SettingRow icon={CalendarRange} label="Mācību gads" value={`${u.studyYear.name}, ${u.class.name}`} onClick={onOpen} />
      <Modal open={open} onClose={onClose} title="Mācību gads" description="Izvēlies mācību gadu un skolu, lai skatītu tās atzīmes, kavējumus un dienasgrāmatu." size="sm">
        <Query q={q} lines={4}>
          {(data) => {
            const rows = rowsOf(data);
            if (!rows.length) return <Empty title="E-klase neatgrieza nevienu mācību gadu." />;
            // Nothing stored: the server answered with its default, which /user describes (class + school).
            const isSelected = (r: Row) =>
              selected
                ? sameIdentity(selected, r.p.identity)
                : r.p.identity.classId === u.class.id && (r.p.user.schoolName ?? "").trim() === u.school.name.trim();
            return (
              <ul className="-mx-3 -my-3" aria-label="Mācību gadi">
                {rows.map((r) => {
                  const on = isSelected(r);
                  return (
                    <li key={`${r.p.identity.profileId}-${r.p.identity.classId}`}>
                      <button type="button" className={cn("flex min-h-14 w-full items-center gap-3 rounded-md px-3 py-2 text-left disabled:opacity-60", on ? "bg-primary/8" : "hover:bg-accent")} disabled={busy} aria-pressed={on} onClick={() => !on && choose(r.p)}>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 font-semibold">
                            {r.year.name}
                            {r.year.isCurrent && <Badge variant="outline">šis gads</Badge>}
                          </span>
                          <span className="block text-sm text-muted-foreground">
                            {r.p.user.className}, {r.p.user.schoolName.trim()}
                          </span>
                        </span>
                        {on && <Check aria-hidden size={20} className="shrink-0 text-primary" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            );
          }}
        </Query>
      </Modal>
    </>
  );
}

// ---- Account ----

function Account({ u, notifications }: { u: User; notifications: ModalState }) {
  const p = u.premiumSubscription;
  const facts = [
    ["Lietotājvārds", u.username],
    ["E-pasts", u.emailAddress],
    ["Tālrunis", u.phoneNumber],
    ["Ģimenes komplekts", p?.isActive ? `Aktīvs${p.endDate ? ` līdz ${numDate(p.endDate)}` : ""}` : "Nav aktīvs"],
  ].filter(([, v]) => v);
  return (
    <section>
      <h2 className="mb-2 text-base">Konts</h2>
      {/* Plain text, not rows in a card: nothing here opens anything. */}
      <dl className="mb-3 grid gap-2">
        {facts.map(([name, v]) => (
          <div key={name} className="flex flex-wrap items-baseline justify-between gap-x-4 px-4">
            <dt className="text-sm text-muted-foreground">{name}</dt>
            <dd className="min-w-0 wrap-anywhere">{v}</dd>
          </div>
        ))}
      </dl>
      <NotificationSetting id={u.userPublicId} {...notifications} />
    </section>
  );
}

const NOTIF_LABELS: Record<string, string> = {
  isEvaluationNotificationsEnabled: "Atzīmes",
  isNonAttendanceNotificationsEnabled: "Kavējumi",
  isHomeTaskNotificationsEnabled: "Mājasdarbi",
  isDiaryAnnouncementNotificationsEnabled: "Dienasgrāmatas ieraksti",
  isBehaviorEntryNotificationsEnabled: "Uzvedības ieraksti",
  isCommunicationNotificationsEnabled: "Vēstules",
  isEvaluationSummaryEnabled: "Atzīmju kopsavilkums",
};

/** Read-only: E-klase's own notification settings. */
function NotificationSetting({ id, open, onOpen, onClose }: { id: string } & ModalState) {
  const q = useQuery({
    queryKey: ["profile", "notifications", id],
    queryFn: () => ek<NotificationSettings>(`/user-settings/notifications/${id}`),
    staleTime: 30 * 60_000,
  });
  if (q.isError) return null; // Not essential; hide rather than show an error block.
  const channels = ([
    ["Lietotnē", q.data?.pushNotifications],
    ["E-pastā", q.data?.email],
    ["SMS", q.data?.sms],
  ] as const).map(([name, c]) => ({
    name,
    on: Object.entries(c ?? {})
      .filter(([k, v]) => v && NOTIF_LABELS[k])
      .map(([k]) => NOTIF_LABELS[k]),
  }));
  const active = channels.filter((c) => c.on.length).map((c) => c.name);
  return (
    <>
      <ul className="overflow-hidden rounded-xl bg-card ring-1 ring-border">
        <SettingRow icon={Bell} label="Paziņojumi" value={q.data && (active.join(", ") || "Izslēgti")} onClick={onOpen} />
      </ul>
      <Modal open={open} onClose={onClose} title="Paziņojumi" description="Paziņojumus var mainīt oficiālajā E-klases lietotnē." size="sm">
        <Query q={q} lines={3}>
          {() => (
            <dl className="grid gap-5">
              {channels.map((c) => (
                <div key={c.name}>
                  <dt className="font-semibold">{c.name}</dt>
                  <dd className="mt-1.5 flex flex-wrap gap-1.5">
                    {c.on.length ? (
                      c.on.map((x) => (
                        <Badge key={x} variant="secondary" className="px-2.5 py-1 text-sm font-normal">
                          {x}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-muted-foreground">Izslēgti</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </Query>
      </Modal>
    </>
  );
}

// ---- Links ----

const SHOWN = 5;

/** The first few school links on the page, everything in a modal. */
function LinksGroup({ open, onOpen, onClose }: ModalState) {
  const q = useQuery({ queryKey: ["profile", "links"], queryFn: () => ek<Links>("/links"), staleTime: 30 * 60_000 });
  return (
    <Query q={q} lines={5}>
      {(l) => {
        const school = l.schoolLinks ?? [];
        const remote = l.remoteSystemsLinks ?? [];
        // SSO links need a one-time token from POST /links/tokenize; opened directly they show a blank page.
        const direct = remote.filter((x) => !x.isSingleSignOn);
        const sso = remote.filter((x) => x.isSingleSignOn);
        const all = [...school, ...direct];
        if (!all.length && !sso.length) return null;
        const more = all.length > SHOWN || sso.length > 0;
        return (
          <>
            <Group title="Saites">
              {all.slice(0, SHOWN).map((x) => (
                <LinkRow key={x.url + x.name} x={x} />
              ))}
              {more && <SettingRow icon={Link2} label="Visas saites" value={all.length ? String(all.length) : undefined} onClick={onOpen} />}
            </Group>
            <Modal open={open} onClose={onClose} title="Saites">
              <div className="grid gap-6">
                {!!school.length && <LinkList title="No skolas" items={school} />}
                {!!direct.length && <LinkList title="Citas sistēmas" items={direct} />}
                {!!sso.length && (
                  <p className="text-sm text-muted-foreground">
                    {sso.map((x) => x.name.trim()).join(", ")} atveras ar E-klases pieslēgšanos tikai oficiālajā lietotnē, tāpēc šeit tās nav.
                  </p>
                )}
              </div>
            </Modal>
          </>
        );
      }}
    </Query>
  );
}

function LinkList({ title, items }: { title: string; items: Link[] }) {
  return (
    <section>
      <h3 className="mb-1">{title}</h3>
      <ul className="-mx-4 [&>li]:border-b [&>li:last-child]:border-b-0">
        {items.map((x) => (
          <LinkRow key={x.url + x.name} x={x} />
        ))}
      </ul>
    </section>
  );
}

function LinkRow({ x }: { x: Link }) {
  const pinned = isPinned(usePinned(), x);
  const home = onHome(useLayout(), x);
  const item = "min-h-11 gap-3 pr-3";
  return (
    <li className="flex items-center pr-1">
      <a href={x.url} target="_blank" rel="noopener noreferrer" className="flex min-h-13 min-w-0 flex-1 items-center gap-3 px-4 py-2 hover:bg-accent focus-visible:-outline-offset-2">
        <span className="min-w-0 flex-1 font-medium wrap-anywhere">{x.name.trim()}</span>
        {pinned && (
          <span title="Piesprausta profilam" className="shrink-0 text-primary">
            <Pin aria-hidden size={15} className="fill-current" />
            <span className="sr-only">(piesprausta)</span>
          </span>
        )}
        <span className="hidden max-w-[34%] truncate text-sm text-muted-foreground sm:inline">{host(x.url)}</span>
        <ExternalLink aria-hidden size={16} className="shrink-0 text-muted-foreground" />
        <span className="sr-only">(atveras jaunā cilnē)</span>
      </a>
      <DropdownMenu>
        <DropdownMenuTrigger className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent focus-visible:-outline-offset-2 aria-expanded:bg-accent" aria-label={`Iespējas: ${x.name.trim()}`} title="Piespraust vai pievienot galvenajai lapai">
          <EllipsisVertical aria-hidden size={18} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem className={item} onSelect={() => togglePin(x)}>
            <Pin aria-hidden />
            {pinned ? "Atspraust no profila" : "Piespraust profilam"}
          </DropdownMenuItem>
          <DropdownMenuItem
            className={item}
            disabled={home}
            onSelect={() => {
              addToHome(x);
              toast.success("Pievienota galvenajai lapai");
            }}
          >
            {home ? <Check aria-hidden /> : <Home aria-hidden />}
            {home ? "Jau galvenajā lapā" : "Pievienot galvenajai lapai"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

/** Pinned links, right under the name so they're the first thing on the Profile tab. */
function PinnedLinks() {
  const pins = usePinned();
  if (!pins.length) return null;
  return (
    <div className="mb-8">
      <Group title="Piespraustās saites">
        {pins.map((x) => (
          <LinkRow key={x.url} x={{ ...x, isSingleSignOn: false }} />
        ))}
      </Group>
    </div>
  );
}

function host(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// ---- About + logout ----

function About() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  return (
    <section>
      <h2 className="mb-2 text-base">Par lietotni</h2>
      <p className="max-w-[60ch] text-sm text-muted-foreground">
        Šī ir neoficiāla E-klases lietotne. Visi dati nāk no E-klases. Ja kaut kas izskatās nepareizi, pārbaudi oficiālajā E-klasē.
      </p>
      <button
        type="button"
        className="mt-4 flex min-h-14 w-full items-center gap-3.5 rounded-xl px-4 font-medium text-destructive ring-1 ring-border hover:bg-destructive/8 disabled:opacity-60"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await logout();
          } catch {
            setBusy(false);
            void qc.resetQueries();
          }
        }}
      >
        <LogOut aria-hidden size={20} strokeWidth={1.9} />
        {busy ? "Iziet…" : "Iziet"}
      </button>
    </section>
  );
}
