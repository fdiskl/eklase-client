import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Baby, Bell, Bug, CalendarRange, Check, ChevronRight, ChevronsUpDown, Code2, EllipsisVertical, ExternalLink, Home, Link2, LogIn, LogOut, Pencil, Pin, Scale, SlidersHorizontal, UserRound } from "lucide-react";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useSwitchProfile, ChildBadge, ChildFacts } from "../../app/ChildMenu";
import { GITHUB_URL } from "../../app/Shell";
import { ek, getProfile, logout } from "../../lib/api";
import { currentChildren, isChild, isParentUser, profilesQuery, sameIdentity } from "../../lib/children";
import { parseDate } from "../../lib/format";
import { setLoginOnly, useLoginOnly } from "../../lib/loginPrefs";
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
import { DockSetting, MenuSetting } from "./Menu";
import { useMe } from "../../lib/me";
import { Avatar } from "../../ui/Avatar";
import { ExternalRow, Group, SettingRow, SwitchRow } from "./Settings";
import { setShowPlainAvg, useShowPlainAvg } from "../grades/prefs";
import { ShortcutsSetting } from "./Shortcuts";
import { PrivacySetting } from "./Privacy";
import { LegalLinks } from "../../app/legalLinks";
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

/**
 * The open setting lives in the URL hash: /profile#zvani opens the bell times. `under` names the dialog a setting is
 * reached from, which stays open beneath it.
 */
function useHashModal(under: Record<string, string>) {
  const { hash, state } = useLocation();
  const navigate = useNavigate();
  const now = hash.slice(1);
  return (id: string) => ({
    open: (() => {
      let current = now;
      while (current) {
        if (current === id) return true;
        current = under[current] ?? "";
      }
      return false;
    })(),
    onOpen: () => navigate({ hash: id }, { state: { opened: true } }),
    // Back to where it was opened from; a link straight here has nothing to go back to.
    onClose: () => void (state?.opened ? navigate(-1) : navigate({ hash: under[id] ?? "" }, { replace: true })),
  });
}

export default function Profile() {
  const user = useUser();
  return (
    <Page title="Profils">
      <Query q={user}>{(u) => <Sections u={u} />}</Query>
    </Page>
  );
}

/** On a phone the look of the app sits behind one "Pielāgošana" row, and the account behind the name. */
function Sections({ u }: { u: User }) {
  const phone = useMedia("(max-width: 899px)");
  const parent = isParentUser(u);
  const look = ["izskats", "krasas", "izvelne", "josla", "isinajumi", "instalet", ...(parent ? ["vards"] : [])];
  const account = ["konts", "pazinojumi", "datubaze", parent ? "berns" : "vards"];
  const under = phone
    ? { ...Object.fromEntries([...look.map((id) => [id, "pielagot"]), ...account.map((id) => [id, "profils"])]), pazinojumi: "konts" }
    : { izskats: "pielagot", krasas: "pielagot", izvelne: "pielagot", isinajumi: "pielagot", josla: "pielagot", pazinojumi: "konts" };
  const modal = useHashModal(under);
  // Keyboard shortcuts only matter where there's a keyboard (a fine pointer is the closest signal).
  const keyboard = useMedia("(any-pointer: fine)");
  const showPlain = useShowPlainAvg();
  const loginOnly = useLoginOnly();
  const custom = modal("pielagot");
  const profile = modal("profils");

  const me = <MeSetting u={u} row={parent || phone} {...modal("vards")} />;
  const child = parent && <ChildSetting u={u} row={phone} {...modal("berns")} />;
  const customRows = (
    <>
      <AppearanceSetting {...modal("izskats")} />
      <ColorsSetting {...modal("krasas")} />
      <MenuSetting {...modal("izvelne")} onDock={phone ? undefined : modal("josla").onOpen} />
      <SwitchRow icon={Scale} label="Parastā vidējā" hint="Rādīt līdzās svērtajai." checked={showPlain} onChange={setShowPlainAvg} />
      <SwitchRow icon={LogIn} label="Tikai pieslēgšanās lapa" hint="Neatvērt sākumlapu pirms pieslēgšanās." checked={loginOnly} onChange={setLoginOnly} />
      {keyboard && <ShortcutsSetting {...modal("isinajumi")} />}
    </>
  );
  const lookRows = (
    <>
      {customRows}
      <DockSetting row={phone} {...modal("josla")} />
      {parent && me}
      {phone && <InstallSetting {...modal("instalet")} />}
    </>
  );
  const accountRows = (
    <>
      {!parent && me}
      {child}
      <AccountRows u={u} details={modal("konts")} notifications={modal("pazinojumi")} privacy={modal("datubaze")} />
    </>
  );
  const study = (
    <Group title="Mācības">
      <YearSetting u={u} {...modal("gads")} />
      <BellsSetting {...modal("zvani")} />
    </Group>
  );
  // Name/avatar action + study + customization + account + app-information rows.
  const leftRows = 1 + 2 + 1 + (parent ? 4 : 3) + 2;
  const links = <LinksGroup {...modal("saites")} showAll={!phone} rowLimit={leftRows} />;
  const about = (
    <section>
      <Group title="Par lietotni">
        <ExternalRow icon={Code2} label="GitHub" value="fdiskl/eklase-client" href={GITHUB_URL} />
        <ExternalRow icon={Bug} label="Ziņot par problēmu" href={`${GITHUB_URL}/issues/new`} />
      </Group>
      <div className="mt-3 grid gap-2 text-sm text-muted-foreground">
        <p>Neoficiāla E-klases lietotne. Ja kaut kas izskatās nepareizi, pārbaudi oficiālajā E-klasē.</p>
        <LegalLinks />
      </div>
    </section>
  );

  if (phone)
    return (
      <>
        <Identity u={u} phone onOpen={profile.onOpen} />
        <div className="grid gap-6">
          {study}
          <Group>
            <SettingRow icon={SlidersHorizontal} label="Pielāgošana" onClick={custom.onOpen} />
          </Group>
          {links}
          {about}
        </div>
        <Modal open={custom.open} onClose={custom.onClose} title="Pielāgošana">
          <Group>{lookRows}</Group>
        </Modal>
        <Modal open={profile.open} onClose={profile.onClose} title="Profils">
          <Group>{accountRows}</Group>
        </Modal>
      </>
    );

  return (
    <>
      <Identity u={u} onOpen={modal(parent ? "berns" : "vards").onOpen} />
      {!parent && me}
      {child}
      <div className="grid items-start gap-x-10 gap-y-6 min-[1100px]:grid-cols-2">
        <div className="grid gap-6">
          {study}
          <Group>
            <SettingRow icon={SlidersHorizontal} label="Pielāgošana" onClick={custom.onOpen} />
          </Group>
          <Group title="Konts">
            {parent && me}
            <AccountRows u={u} details={modal("konts")} notifications={modal("pazinojumi")} privacy={modal("datubaze")} />
          </Group>
          {about}
        </div>
        <div className="grid gap-6">{links}</div>
      </div>
      <DockSetting row={false} {...modal("josla")} />
      <Modal open={custom.open} onClose={custom.onClose} title="Pielāgošana">
        <Group>{customRows}</Group>
      </Modal>
    </>
  );
}

type ModalState = { open: boolean; onOpen: () => void; onClose: () => void };

/** Who this is. A phone taps it for the account; a desktop has a button to change the name or the child. */
function Identity({ u, phone, onOpen }: { u: User; phone?: boolean; onOpen: () => void }) {
  const nick = useMe().name.trim();
  const full = `${u.firstName} ${u.lastName}`;
  // The name is the child's, the role the parent's own (under "Konta dati").
  const parent = isParentUser(u);
  const action = phone ? "Profils" : parent ? "Mainīt bērnu" : "Vārds un avatārs";
  const Icon = parent ? ChevronsUpDown : Pencil;
  return (
    <div className={cn("relative mb-6 flex items-center gap-4", phone && "rounded-xl bg-card p-3 ring-1 ring-border")}>
      {parent ? (
        <ChildBadge first={u.firstName} last={u.lastName} className="size-14 text-lg font-bold" />
      ) : (
        <Avatar first={u.firstName} last={u.lastName} className="size-14 bg-primary/8 text-lg font-bold text-primary" emojiClass="text-3xl" />
      )}
      <div className={cn("min-w-0", phone && "flex-1")}>
        <h2 className="text-xl font-bold wrap-anywhere">{(!parent && nick) || full}</h2>
        <p className="text-sm text-muted-foreground">
          {!parent && nick && `${full}, `}
          {u.class.name}, {u.school.name.trim()}
        </p>
      </div>
      {phone ? (
        <>
          <ChevronRight aria-hidden size={18} className="shrink-0 text-muted-foreground" />
          <button type="button" className="absolute inset-0 rounded-xl active:bg-foreground/5" aria-haspopup="dialog" aria-label={`${action}: ${full}`} onClick={onOpen} />
        </>
      ) : (
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground ring-1 ring-border hover:bg-accent" aria-haspopup="dialog" aria-label={action} title={action} onClick={onOpen}>
          <Icon aria-hidden size={18} />
        </button>
      )}
    </div>
  );
}

// ---- Children (parents) ----

function ChildSetting({ u, row, open, onOpen, onClose }: { u: User; row: boolean } & ModalState) {
  const { go, busy } = useSwitchProfile();
  const q = useQuery(profilesQuery);
  return (
    <>
      {row && <SettingRow icon={Baby} label="Bērns" value={u.firstName} onClick={onOpen} />}
      <Modal open={open} onClose={onClose} title="Bērns" size="sm">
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
      <SettingRow icon={CalendarRange} label="Mācību gads" value={u.studyYear.name} onClick={onOpen} />
      <Modal open={open} onClose={onClose} title="Mācību gads" size="sm">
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

function AccountRows({ u, details, notifications, privacy }: { u: User; details: ModalState; notifications: ModalState; privacy: ModalState }) {
  const p = u.premiumSubscription;
  const facts = [
    ["Lietotājvārds", u.username],
    ["Tava loma E-klasē", isParentUser(u) ? u.personTypeName : cap(u.personTypeName)],
    ["E-pasts", u.emailAddress],
    ["Tālrunis", u.phoneNumber],
    ["Ģimenes komplekts", p?.isActive ? `Aktīvs${p.endDate ? ` līdz ${numDate(p.endDate)}` : ""}` : "Nav aktīvs"],
  ].filter(([, v]) => v);
  return (
    <>
      <SettingRow icon={UserRound} label="Konta dati" onClick={details.onOpen} />
      <PrivacySetting {...privacy} />
      <Logout />
      <Modal open={details.open} onClose={details.onClose} title="Konta dati" size="sm">
        <div className="grid gap-6">
          <dl className="grid gap-4">
            {facts.map(([name, v]) => (
              <div key={name}>
                <dt className="text-sm text-muted-foreground">{name}</dt>
                <dd className="wrap-anywhere">{v}</dd>
              </div>
            ))}
          </dl>
          <Group title="Paziņojumi">
            <NotificationSetting id={u.userPublicId} {...notifications} />
          </Group>
        </div>
      </Modal>
    </>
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
      <SettingRow icon={Bell} label="Paziņojumi" value={q.data && (active.join(", ") || "Izslēgti")} onClick={onOpen} />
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

const PHONE_SHOWN = 3;

/** Pinned links, then school links; phones show a short list and the rest in a modal. */
function LinksGroup({ open, onOpen, onClose, showAll = false, rowLimit }: ModalState & { showAll?: boolean; rowLimit: number }) {
  const q = useQuery({ queryKey: ["profile", "links"], queryFn: () => ek<Links>("/links"), staleTime: 30 * 60_000 });
  const pins = usePinned();
  // Pins are kept on the account, so they show even while the school's list can't be had.
  if (!q.data && !pins.length) return <Query q={q} lines={3}>{() => null}</Query>;
  const school = q.data?.schoolLinks ?? [];
  const remote = q.data?.remoteSystemsLinks ?? [];
  // SSO links need a one-time token from POST /links/tokenize; opened directly they show a blank page.
  const direct = remote.filter((x) => !x.isSingleSignOn);
  const sso = remote.filter((x) => x.isSingleSignOn);
  const all = [...school, ...direct];
  if (!pins.length && !all.length && !sso.length) return null;
  const rest = all.filter((x) => !isPinned(pins, x));
  const candidates = [...pins.map((x) => ({ ...x, isSingleSignOn: false })), ...rest];
  const hasMore = candidates.length > (showAll ? rowLimit : PHONE_SHOWN) || sso.length > 0;
  const shown = candidates.slice(0, showAll ? Math.max(0, rowLimit - Number(hasMore)) : PHONE_SHOWN);
  const hidden = candidates.length > shown.length;
  const more = hidden || sso.length > 0;
  return (
    <>
      <Group title="Saites">
        {shown.map((x) => (
          <LinkRow key={x.url + x.name} x={x} />
        ))}
        {more && <SettingRow icon={Link2} label="Visas saites" value={hidden ? String(all.length) : undefined} onClick={onOpen} />}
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

// ---- Logout ----

function Logout() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  return (
    <li>
      <button
        type="button"
        className="flex min-h-14 w-full items-center gap-3.5 px-4 text-left font-medium text-destructive hover:bg-destructive/8 focus-visible:-outline-offset-2 disabled:opacity-60"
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
    </li>
  );
}
