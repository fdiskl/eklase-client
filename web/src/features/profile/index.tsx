import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ek, getProfile, logout, setProfile, type ProfileIdentity } from "../../lib/api";
import { parseDate } from "../../lib/format";
import { useUser } from "../../lib/queries";
import type { User } from "../../lib/types";
import { Card } from "../../ui/Card";
import { Button, Tag } from "../../ui/Controls";
import { Ruled } from "../../ui/List";
import { Page } from "../../ui/Page";
import { Bells } from "./Bells";
import { Colors } from "./Colors";
import { Empty, Query } from "../../ui/States";
import type { Link, Links, NotificationSettings, ProfilesByYear, YearProfile } from "./types";
import s from "./Profile.module.css";

/** "30.07.2027." */
const numDate = (x: string) => {
  const d = parseDate(x);
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}.`;
};

export default function Profile() {
  const user = useUser();
  const { hash } = useLocation();
  const ready = user.isSuccess;
  // /profile#zvani: scroll to that card, and again while the cards above it finish loading (they change height).
  useEffect(() => {
    if (!ready || !hash) return;
    const id = decodeURIComponent(hash.slice(1));
    let userScrolled = false;
    const stop = () => (userScrolled = true);
    const go = () => !userScrolled && document.getElementById(id)?.scrollIntoView({ block: "start" });
    const timers = [0, 250, 600, 1200].map((ms) => setTimeout(go, ms));
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchmove", stop, { passive: true });
    window.addEventListener("keydown", stop);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchmove", stop);
      window.removeEventListener("keydown", stop);
    };
  }, [ready, hash]);
  return (
    <Page title="Profils">
      <Query q={user}>
        {(u) => (
          <div className={s.stack}>
            <Details u={u} />
            <Years u={u} />
            <Bells />
            <Colors />
            <LinksSection />
            <Notifications id={u.userPublicId} />
            <About />
          </div>
        )}
      </Query>
    </Page>
  );
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

function Facts({ rows }: { rows: [string, React.ReactNode | undefined | null][] }) {
  return (
    <dl className={s.facts}>
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
    </dl>
  );
}

type Premium = NonNullable<User["premiumSubscription"]> & { isActiveTillEndOfYear?: boolean };

function Details({ u }: { u: User }) {
  const p = u.premiumSubscription as Premium | undefined;
  const name = `${u.firstName} ${u.lastName}`;
  const initials = `${u.firstName.charAt(0)}${u.lastName.charAt(0)}`.toLocaleUpperCase("lv-LV");
  return (
    <Card className={s.me}>
      <div className={s.meHead}>
        <span className={s.meAvatar} aria-hidden>
          {initials}
        </span>
        <div className={s.meText}>
          <h2 className={s.meName}>{name}</h2>
          <p className={s.meClass}>
            {cap(u.personTypeName)}, {u.class.name}
          </p>
          <p className={s.meSchool}>{u.school.name.trim()}</p>
        </div>
      </div>
      <p className={`${s.plus} ${p?.isActive ? s.plusOn : ""}`}>
        <span className={s.plusDot} aria-hidden />
        <span>
          E-klase Pluss: <b>{p?.isActive ? `aktīvs${p.endDate ? ` līdz ${numDate(p.endDate)}` : ""}` : "nav aktīvs"}</b>
        </span>
      </p>
      <Facts
        rows={[
          ["Lietotājvārds", u.username],
          ["E-pasts", u.emailAddress],
          ["Tālrunis", u.phoneNumber],
        ]}
      />
    </Card>
  );
}

// ---- Study-year switcher ----

const sameIdentity = (a: ProfileIdentity | null, b: ProfileIdentity) => !!a && a.profileId === b.profileId && a.classId === b.classId;

const SHOWN = 4;

function Years({ u }: { u: User }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["profile", "by-year"], queryFn: () => ek<ProfilesByYear>("/user/profiles/by-year"), staleTime: 10 * 60_000 });
  const [all, setAll] = useState(false);
  const selected = getProfile();

  const choose = (isCurrent: boolean, p: YearProfile) => {
    setProfile(isCurrent ? null : p.identity);
    qc.resetQueries();
  };

  return (
    <Card title="Mācību gads">
      <Query q={q} lines={3}>
        {(data) => {
          const rows = (data.studyYears ?? []).flatMap((y) => (y.profiles ?? []).map((p) => ({ year: y, p })));
          if (!rows.length) return <Empty title="E-klase neatgrieza neviena mācību gada." />;
          const isSelected = (r: (typeof rows)[number]) =>
            sameIdentity(selected, r.p.identity) || (!selected && r.year.isCurrent) || (!selected && !rows.some((x) => x.year.isCurrent) && r.p.identity.classId === u.class.id);
          const selIndex = rows.findIndex(isSelected);
          const visible = all || selIndex >= SHOWN ? rows : rows.slice(0, SHOWN);
          return (
            <>
              <p className={s.note}>Izvēlies gadu, lai skatītu tā atzīmes, kavējumus un dienasgrāmatu.</p>
              <ul className={s.years} aria-label="Mācību gadi">
                {visible.map((r) => {
                  const on = isSelected(r);
                  return (
                    <li key={`${r.year.name}-${r.p.identity.classId}`}>
                      <button type="button" className={s.year} aria-pressed={on} onClick={() => !on && choose(r.year.isCurrent, r.p)}>
                        <span className={s.check} aria-hidden>
                          {on && (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M5 12.5l4.5 4.5L19 7.5" />
                            </svg>
                          )}
                        </span>
                        <span className={s.yearBody}>
                          <span className={s.yearName}>
                            {r.year.name} {r.year.isCurrent && <Tag>šis gads</Tag>}
                          </span>
                          <span className={s.yearMeta}>
                            {r.p.user.className}, {r.p.user.schoolName.trim()}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {rows.length > SHOWN && selIndex < SHOWN && (
                <button type="button" className={s.more} onClick={() => setAll(!all)} aria-expanded={all}>
                  {all ? "Rādīt mazāk" : `Rādīt visus gadus (${rows.length})`}
                </button>
              )}
            </>
          );
        }}
      </Query>
    </Card>
  );
}

// ---- Links ----

function LinksSection() {
  const q = useQuery({ queryKey: ["profile", "links"], queryFn: () => ek<Links>("/links"), staleTime: 30 * 60_000 });
  return (
    <Card title="Saites">
      <Query q={q} lines={4}>
        {(l) => {
          const school = l.schoolLinks ?? [];
          const remote = l.remoteSystemsLinks ?? [];
          // SSO links need a one-time token from POST /links/tokenize; opened directly they show a blank page.
          const open = remote.filter((x) => !x.isSingleSignOn);
          const sso = remote.filter((x) => x.isSingleSignOn);
          if (!school.length && !remote.length) return <Empty title="Skola nav pievienojusi nevienu saiti." />;
          return (
            <>
              {!!school.length && (
                <>
                  <h3 className={s.h3}>No skolas</h3>
                  <LinkList items={school} limit={6} />
                </>
              )}
              {!!open.length && (
                <>
                  <h3 className={s.h3}>Citas sistēmas</h3>
                  <LinkList items={open} />
                </>
              )}
              {!!sso.length && (
                <p className={s.note}>
                  {sso.map((x) => x.name).join(", ")} atveras ar E-klases pieslēgšanos tikai oficiālajā lietotnē, tāpēc šeit tās nav.
                </p>
              )}
            </>
          );
        }}
      </Query>
    </Card>
  );
}

function LinkList({ items, limit }: { items: Link[]; limit?: number }) {
  const [all, setAll] = useState(false);
  const cut = limit && items.length > limit + 2 ? limit : undefined;
  const shown = cut && !all ? items.slice(0, cut) : items;
  return (
    <>
    <Ruled>
      {shown.map((x) => (
        <li key={x.url + x.name} className={s.linkRow}>
          <a href={x.url} target="_blank" rel="noopener noreferrer" className={s.link}>
            <span className={s.linkName}>{x.name.trim()}</span>
            <span className={s.linkHost}>{host(x.url)}</span>
            <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={s.ext}>
              <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" />
            </svg>
            <span className="visually-hidden">(atveras jaunā cilnē)</span>
          </a>
        </li>
      ))}
    </Ruled>
      {cut && (
        <button type="button" className={s.more} onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? "Rādīt mazāk" : `Rādīt visas saites (${items.length})`}
        </button>
      )}
    </>
  );
}

function host(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// ---- Notifications (read-only) ----

const NOTIF_LABELS: Record<string, string> = {
  isEvaluationNotificationsEnabled: "atzīmes",
  isNonAttendanceNotificationsEnabled: "kavējumi",
  isHomeTaskNotificationsEnabled: "mājasdarbi",
  isDiaryAnnouncementNotificationsEnabled: "dienasgrāmatas ieraksti",
  isBehaviorEntryNotificationsEnabled: "uzvedības ieraksti",
  isCommunicationNotificationsEnabled: "vēstules",
  isEvaluationSummaryEnabled: "atzīmju kopsavilkums",
};

function Notifications({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ["profile", "notifications", id],
    queryFn: () => ek<NotificationSettings>(`/user-settings/notifications/${id}`),
    staleTime: 30 * 60_000,
  });
  if (q.isError) return null; // Not essential; hide rather than show an error block.
  const channels: [string, Record<string, boolean> | null | undefined][] = q.data
    ? [
        ["Lietotnē", q.data.pushNotifications],
        ["E-pastā", q.data.email],
        ["SMS", q.data.sms],
      ]
    : [];
  const describe = (c: Record<string, boolean> | null | undefined) => {
    const on = Object.entries(c ?? {})
      .filter(([k, v]) => v && NOTIF_LABELS[k])
      .map(([k]) => NOTIF_LABELS[k]);
    return on.length ? cap(on.join(", ")) : "Izslēgti";
  };
  return (
    <Card title="Paziņojumi">
      <Query q={q} lines={2}>
        {() => (
          <>
            <Facts rows={channels.map(([name, c]) => [name, describe(c)])} />
            <p className={s.note}>Paziņojumus var mainīt oficiālajā E-klases lietotnē.</p>
          </>
        )}
      </Query>
    </Card>
  );
}

// ---- About + logout ----

function About() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  return (
    <Card title="Par lietotni">
      <p className={s.about}>
        Šī ir neoficiāla E-klases lietotne. Visi dati nāk no E-klases; lietotne tos tikai parāda un E-klasē neko nemaina. Ja kaut kas
        izskatās nepareizi, pārbaudi oficiālajā E-klasē.
      </p>
      <Button
        variant="ghost"
        className={s.logout}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await logout();
          } finally {
            qc.resetQueries();
          }
        }}
      >
        {busy ? "Iziet…" : "Iziet"}
      </Button>
    </Card>
  );
}
