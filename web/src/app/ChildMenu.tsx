// A parent's way between children: at the top of the desktop rail, and in a row above every page on phones.
import { useQueryClient } from "@tanstack/react-query";
import { CalendarX2, Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { YearProfile } from "../features/profile/types";
import type { ProfileIdentity } from "../lib/api";
import { isChild, isParentUser, switchProfile, useChildren } from "../lib/children";
import { plural } from "../lib/format";
import { useUser } from "../lib/queries";
import { personStyle } from "../lib/subjects";
import type { User } from "../lib/types";

/** A child's initials, in a colour of their own: what tells the children apart at a glance. */
export function ChildBadge({ first, last, className }: { first: string; last: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--subj)_18%,var(--sheet))] text-sm font-semibold text-foreground ring-1 ring-(--subj)", className)}
      style={personStyle(`${first} ${last}`)}
    >
      {first.charAt(0) + last.charAt(0)}
    </span>
  );
}

/** Class, school and unread mail, under a child's name. */
export function ChildFacts({ p, mail = true }: { p: YearProfile; mail?: boolean }) {
  const unread = (mail && p.notifications?.summary?.mailMessageCount) || 0;
  return (
    <span className="block text-sm text-muted-foreground">
      {p.user.className}, {p.user.schoolName.trim()}
      {unread > 0 && <span className="block font-medium text-foreground">{plural(unread, "nelasīta vēstule", "nelasītas vēstules")}</span>}
    </span>
  );
}

/** Switches to a profile and moves off addresses that belong to the old one (an open letter or grade), keeping the diary's week. */
export function useSwitchProfile() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [busy, setBusy] = useState(false);
  const leave = () => {
    const page = `/${pathname.split("/")[1]}`;
    const week = page === "/diary" && new URLSearchParams(search).get("week");
    return navigate(week ? `${page}?week=${week}` : page, { replace: true });
  };
  const go = async (identity: ProfileIdentity) => {
    setBusy(true);
    try {
      await switchProfile(qc, identity, leave);
    } catch {
      toast.error("Neizdevās pārslēgt. Mēģini vēlreiz pēc brīža.");
    } finally {
      setBusy(false);
    }
  };
  return { go, busy };
}

function Menu({ u, compact, className }: { u: User; compact?: boolean; className?: string }) {
  const { children, refresh } = useChildren();
  const { go, busy } = useSwitchProfile();
  const name = `${u.firstName} ${u.lastName}`;
  const label = (
    <>
      <ChildBadge first={u.firstName} last={u.lastName} />
      <span className={compact ? "sr-only" : "grid min-w-0 flex-1 text-left leading-tight"}>
        <span className="truncate text-[0.9375rem] font-semibold">{u.firstName}</span>
        <span className="truncate text-xs text-muted-foreground">{u.class.name} klase</span>
      </span>
    </>
  );
  const box = cn("flex min-h-12 min-w-0 items-center gap-2.5 rounded-xl px-1.5 py-1", compact && "justify-center", className);
  // Nothing to switch between: just say whose this is.
  if (children.length < 2) return <div className={box} title={name}>{label}</div>;
  return (
    <DropdownMenu onOpenChange={(open) => open && refresh()}>
      <DropdownMenuTrigger className={cn(box, "hover:bg-foreground/5 aria-expanded:bg-foreground/5")} aria-label={`Bērns: ${name}, ${u.class.name} klase. Pārslēgt`} title={compact ? name : undefined} aria-busy={busy}>
        {label}
        {!compact && (busy ? <Loader2 aria-hidden size={16} className="shrink-0 animate-spin text-muted-foreground" /> : <ChevronsUpDown aria-hidden size={16} className="shrink-0 text-muted-foreground" />)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80 max-w-[calc(100vw-2rem)]">
        <DropdownMenuLabel className="text-muted-foreground">Kura bērna E-klasi rādīt</DropdownMenuLabel>
        {children.map((p) => {
          const on = isChild(p, u);
          return (
            <DropdownMenuItem key={`${p.identity.profileId}-${p.identity.classId}`} className="gap-3 px-2.5 py-2" aria-current={on || undefined} onSelect={() => (!on || u.isArchived) && void go(p.identity)}>
              <ChildBadge first={p.user.firstName} last={p.user.lastName} />
              <span className="min-w-0 flex-1">
                <span className="block text-[0.9375rem] font-semibold">
                  {p.user.firstName} {p.user.lastName}
                </span>
                {/* The rail and tab bar already count the open child's unread mail, and more freshly. */}
                <ChildFacts p={p} mail={!on} />
              </span>
              {on && <Check aria-hidden className="size-5 text-primary" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function RailChild({ compact }: { compact: boolean }) {
  const u = useUser().data;
  return u && isParentUser(u) ? <Menu u={u} compact={compact} className="mt-5 w-full" /> : null;
}

/** Phones: whose page this is, and the one thing a parent does in a hurry in the morning. */
export function ChildBar() {
  const u = useUser().data;
  // The attendance page has its own button.
  const onAttendance = useLocation().pathname.startsWith("/attendance");
  if (!u || !isParentUser(u)) return null;
  return (
    <div className="@container flex items-center justify-between gap-3 border-b px-2.5 py-1.5 min-[900px]:hidden">
      <Menu u={u} className="max-w-[60%]" />
      {!u.isArchived && !onAttendance && (
        <Link to="/attendance?apply=1" className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold text-primary hover:bg-accent @max-[23rem]:w-min @max-[23rem]:text-right @max-[23rem]:leading-tight">
          {/* On a narrow bar the words take two lines and the icon goes, so the child's name and class stay readable. */}
          <CalendarX2 aria-hidden size={18} className="@max-[23rem]:hidden" />
          Pieteikt kavējumu
        </Link>
      )}
    </div>
  );
}
