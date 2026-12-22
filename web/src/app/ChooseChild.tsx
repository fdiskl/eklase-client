// A parent signed in and no child is selected yet on this device: ask which one to open. A single child opens by itself.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { logout } from "../lib/api";
import { currentChildren, profilesQuery, switchProfile } from "../lib/children";
import { plural } from "../lib/format";
import { Empty, ErrorState, Query } from "../ui/States";
import type { YearProfile } from "../features/profile/types";
import { ChildBadge } from "./ChildMenu";
import { BrandMark } from "./Shell";

export function ChooseChild() {
  const qc = useQueryClient();
  const q = useQuery(profilesQuery);
  const children = currentChildren(q.data);
  const only = children.length === 1 ? children[0] : null;
  const [busy, setBusy] = useState<YearProfile | null>(null);
  const [failed, setFailed] = useState<{ error: unknown; p: YearProfile } | null>(null);

  const open = async (p: YearProfile) => {
    setBusy(p);
    setFailed(null);
    try {
      await switchProfile(qc, p.identity);
    } catch (error) {
      setFailed({ error, p });
      setBusy(null);
    }
  };
  const onlyKey = only && `${only.identity.profileId}-${only.identity.classId}`;
  useEffect(() => {
    if (only) void open(only);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlyKey]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <main className="flex w-full max-w-[880px] flex-col items-center">
        <BrandMark className="size-12 rounded-xl text-2xl" />
        <h1 className="mt-5 text-center text-balance">{only ? "Atver E-klasi…" : "Kuru bērnu atvērt?"}</h1>
        {!only && <p className="mt-2 text-center text-muted-foreground">Vēlāk vari pārslēgties jebkurā lapā.</p>}
        <div className="mt-8 w-full min-[720px]:mt-10">
          <Query q={q} lines={4}>
            {() =>
              children.length ? (
                <ul className="flex flex-col gap-3 min-[720px]:flex-row min-[720px]:flex-wrap min-[720px]:justify-center min-[720px]:gap-5">
                  {children.map((p) => (
                    <li key={`${p.identity.profileId}-${p.identity.classId}`} className="min-[720px]:w-[17rem]">
                      <ChildCard p={p} busy={busy === p} disabled={!!busy} onOpen={() => void open(p)} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty title="Šim kontam E-klasē nav piesaistīts neviens bērns." hint="Bērnu var pievienot oficiālajā E-klases lietotnē." />
              )
            }
          </Query>
          {failed && (
            <div className="mx-auto mt-5 max-w-[480px]">
              <ErrorState error={failed.error} retry={() => open(failed.p)} />
            </div>
          )}
        </div>
        <Button variant="link" className="mt-6 h-11 text-muted-foreground" onClick={() => void logout().catch(() => qc.resetQueries())}>
          Iziet no konta
        </Button>
      </main>
    </div>
  );
}

/** One child: a row on phones, an upright card where they fit side by side. */
function ChildCard({ p, busy, disabled, onOpen }: { p: YearProfile; busy: boolean; disabled: boolean; onOpen: () => void }) {
  const unread = p.notifications?.summary?.mailMessageCount || 0;
  return (
    <button
      type="button"
      disabled={disabled}
      aria-busy={busy}
      onClick={onOpen}
      className={cn(
        "flex h-full w-full items-center gap-4 rounded-2xl border bg-card p-4 text-left shadow-xs transition-[border-color,box-shadow] hover:border-primary hover:shadow-(--shadow-pop)",
        "min-[720px]:flex-col min-[720px]:gap-0 min-[720px]:px-5 min-[720px]:py-7 min-[720px]:text-center",
        disabled && !busy && "opacity-50",
      )}
    >
      <span className="relative shrink-0">
        <ChildBadge first={p.user.firstName} last={p.user.lastName} className="size-14 text-lg min-[720px]:size-20 min-[720px]:text-2xl" />
        {busy && (
          <span className="absolute inset-0 grid place-items-center rounded-full bg-card/80">
            <Loader2 aria-hidden className="size-6 animate-spin text-primary" />
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col min-[720px]:mt-4 min-[720px]:w-full min-[720px]:items-center">
        <span className="text-lg leading-snug font-semibold text-balance">
          {p.user.firstName} {p.user.lastName}
        </span>
        <span className="mt-0.5 font-medium">{p.user.className} klase</span>
        <span className="text-sm text-balance text-muted-foreground">{p.user.schoolName.trim()}</span>
        {unread > 0 && (
          <span className="mt-1.5 flex items-center gap-1.5 text-sm text-muted-foreground min-[720px]:mt-auto min-[720px]:pt-4">
            <Mail aria-hidden size={15} />
            {plural(unread, "nelasīta vēstule", "nelasītas vēstules")}
          </span>
        )}
      </span>
    </button>
  );
}
