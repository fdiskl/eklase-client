// Pasts. URLs: /mail?f=<folder>&q=<search> for the list, /mail/<id>?f=… for a message.
// Desktop (≥900px): list on the left, message beside it. Narrower: the message opens in a modal over the list.
// The composer is a modal over either; opening it writes nothing to E-klase.
import { useQueryClient } from "@tanstack/react-query";
import { Mail as MailIcon, PenLine } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ek } from "../../lib/api";
import { plural } from "../../lib/format";
import { intent } from "../../lib/intent";
import { useUser } from "../../lib/queries";
import { Button, Segmented } from "../../ui/Controls";
import { Loading } from "../../ui/States";
import { Modal } from "../../ui/Modal";
import { Page } from "../../ui/Page";
import { loadCompose } from "./composeLoader";
import { draftSeed, loadBackup, newSeed, type ComposeSeed } from "./letter";
import { FOLDERS, folderBySlug, folderQs, type FolderDef } from "./folders";
import { MailList } from "./MailList";
import { ReaderModal, ReaderPane } from "./Message";
import { useFolderIds, useFolders } from "./queries";
import type { MailMessage } from "./types";
import { useMedia } from "@/lib/useMedia";
import { cn } from "@/lib/utils";

const Compose = lazy(() => loadCompose().then((m) => ({ default: m.Compose })));

/** Desktop, nothing open: what's waiting, centred in the visible part of the reading pane. */
function NothingOpen({ folder }: { folder: FolderDef }) {
  const unread = useFolderIds("standardType_fmft_unread").data?.length ?? 0;
  const waiting = unread > 0 && (folder.slug === "inbox" || folder.slug === "unread");
  return (
    <div className="flex h-[calc(100dvh-14rem)] min-h-60 flex-col items-center justify-center gap-1 px-4 text-center">
      <MailIcon aria-hidden size={32} strokeWidth={1.5} className="mb-2 text-muted-foreground" />
      <p className="font-semibold">{waiting ? plural(unread, "nelasīta vēstule", "nelasītas vēstules") : "Neviena vēstule nav atvērta."}</p>
    </div>
  );
}

function FolderTabs({ folder, className }: { folder: FolderDef; className?: string }) {
  const navigate = useNavigate();
  const folders = useFolders();
  const unread = useFolderIds("standardType_fmft_unread");
  // Only show folders the account actually has (all of them while /mail/folders loads).
  const available = folders.data ? FOLDERS.filter((f) => folders.data.some((x) => x.type === f.type) || f === folder) : FOLDERS;
  const unreadCount = unread.data?.length ?? 0;

  return (
    <div className={cn("mb-5 max-w-full min-w-0", className)}>
      <Segmented
        label="Mapes"
        value={folder.slug}
        onChange={(slug) => navigate(`/mail${folderQs(folderBySlug(slug))}`)}
        options={available.map((f) => ({
          value: f.slug,
          label:
            f.slug === "unread" && unreadCount > 0 ? (
              <>
                {f.label} <span className="ml-0.5 rounded-full bg-urgent px-1.5 py-px text-xs font-semibold text-urgent-foreground tabular-nums">{unreadCount}</span>
              </>
            ) : (
              f.label
            ),
        }))}
      />
    </div>
  );
}

export default function Mail() {
  const params = useParams();
  const [sp] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const wide = useMedia("(min-width: 900px)");
  const me = useUser().data;
  const user = me?.userPublicId ?? "";
  // The archived-year banner is pinned to the top too: keep clear of it.
  const archived = !!me?.isArchived;
  // Text left unsaved by a reload or an expired session opens again.
  const [compose, setCompose] = useState<ComposeSeed | null>(() => loadBackup(user));
  const rest = (params["*"] ?? "").replace(/\/+$/, "");
  const folder = folderBySlug(sp.get("f"));
  const id = /^\d+$/.test(rest) ? Number(rest) : null;

  // Going elsewhere in the app closes the composer (it blocks navigation itself while there is unsaved text).
  const here = location.pathname + location.search;
  const opened = useRef(here);
  useEffect(() => {
    if (opened.current !== here) setCompose(null);
    opened.current = here;
  }, [here]);

  // Drafts are read fresh, so continuing one never overwrites a newer version with a cached one.
  const openDraft = async (draftId: number) => {
    try {
      const m = await qc.fetchQuery({ queryKey: ["mail", "message", draftId], queryFn: () => ek<MailMessage>(`/mail/messages/${draftId}`), staleTime: 0 });
      setCompose(draftSeed(m));
    } catch {
      toast.error("Melnrakstu neizdevās atvērt. Mēģini vēlreiz.");
    }
  };
  const onCompose = (seed: ComposeSeed) => {
    void loadCompose();
    if (seed.draftId !== null) void openDraft(seed.draftId);
    else setCompose(seed);
  };

  // Warm the editor after the mail page has settled, without delaying first paint.
  useEffect(() => {
    const warm = () => { void loadCompose(); };
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const idleId = idleWindow.requestIdleCallback?.(warm, { timeout: 3000 });
    const timeoutId = idleId === undefined ? window.setTimeout(warm, 1200) : undefined;
    return () => {
      if (idleId !== undefined) idleWindow.cancelIdleCallback?.(idleId);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, []);

  const closeMessage = () => {
    // Came from the list: step back in history so the back stack stays tidy.
    if ((location.state as { fromList?: boolean } | null)?.fromList) navigate(-1);
    else navigate(`/mail${location.search}`);
  };

  if (rest && id === null) return <Navigate to={`/mail${folderQs(folder)}`} replace />;

  const write = (
    <Button variant="primary" className="pointer-coarse:h-11" {...intent(() => { void loadCompose(); })} onClick={() => setCompose(newSeed())}>
      <PenLine aria-hidden /> <span className="max-[359px]:sr-only">Rakstīt</span>
    </Button>
  );

  // Narrow: Rakstīt sits beside the search, which stays on screen while the list scrolls.
  return (
    <Page wide title="Pasts" actions={wide ? write : undefined}>
      {/* Above the pinned search row's safe-area backing, which would otherwise cover the tabs on notched phones. */}
      <FolderTabs folder={folder} className={archived ? undefined : "relative z-20"} />
      {wide ? (
        <div className="grid grid-cols-[minmax(260px,2fr)_minmax(0,3.5fr)] gap-6 min-[1100px]:grid-cols-[minmax(320px,2fr)_minmax(0,3.5fr)] min-[1100px]:gap-8">
          <div className="max-w-[480px]">
            <MailList folder={folder} selectedId={id} onOpenDraft={openDraft} pinned={!archived} />
          </div>
          <div className="min-h-[70dvh] border-l pl-6 min-[1100px]:pl-8">
            {/* Keyed so each message starts at its top. The wheel carries on to the page at either end. */}
            <div key={id} className={cn("sticky -mx-1 overflow-y-auto px-1", archived ? "top-14 max-h-[calc(100dvh-5rem)]" : "top-2 max-h-[calc(100dvh-2rem)]")}>
              {id !== null ? (
                <ReaderPane id={id} folder={folder} onCompose={onCompose} />
              ) : (
                <NothingOpen folder={folder} />
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          <MailList folder={folder} selectedId={null} onOpenDraft={openDraft} pinned={!archived} action={write} />
          {id !== null && <ReaderModal key={id} id={id} folder={folder} onCompose={onCompose} onClose={closeMessage} />}
        </>
      )}
      {compose && (
        <Suspense fallback={<Modal open onClose={() => setCompose(null)} title="Rakstīt vēstuli" fill><div className="flex flex-1 items-center justify-center" role="status"><Loading /> <span className="sr-only">Ielādē redaktoru…</span></div></Modal>}>
          <Compose key={`${compose.messageType}-${compose.draftId}-${compose.previousMessageId}`} seed={compose} onClose={() => setCompose(null)} />
        </Suspense>
      )}
    </Page>
  );
}
