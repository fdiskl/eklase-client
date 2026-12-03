// Pasts. URLs: /mail?f=<folder>&q=<search> for the list, /mail/<id>?f=… for a message.
// Desktop (≥900px): list on the left, message beside it. Narrower: the message opens in a modal over the list.
// The composer is a modal over either; opening it writes nothing to E-klase.
import { useQueryClient } from "@tanstack/react-query";
import { PenLine } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ek } from "../../lib/api";
import { useUser } from "../../lib/queries";
import { Button, Segmented } from "../../ui/Controls";
import { Page } from "../../ui/Page";
import { Empty } from "../../ui/States";
import { Compose } from "./Compose";
import { draftSeed, loadBackup, newSeed, type ComposeSeed } from "./letter";
import { FOLDERS, folderBySlug, folderQs, type FolderDef } from "./folders";
import { MailList } from "./MailList";
import { ReaderModal, ReaderPane } from "./Message";
import { useFolderIds, useFolders } from "./queries";
import type { MailMessage } from "./types";
import { useMedia } from "@/lib/useMedia";

function FolderTabs({ folder }: { folder: FolderDef }) {
  const navigate = useNavigate();
  const folders = useFolders();
  const unread = useFolderIds("standardType_fmft_unread");
  const ref = useRef<HTMLDivElement>(null);
  // Only show folders the account actually has (all of them while /mail/folders loads).
  const available = folders.data ? FOLDERS.filter((f) => folders.data.some((x) => x.type === f.type) || f === folder) : FOLDERS;
  const unreadCount = unread.data?.length ?? 0;

  // Keep the selected folder in view on narrow screens, where the control scrolls sideways.
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    const bar = el?.parentElement;
    if (el && bar) bar.scrollLeft = Math.max(0, el.offsetLeft - (bar.clientWidth - el.offsetWidth) / 2);
  }, [folder.slug]);

  return (
    <div ref={ref} className="mb-5 max-w-full min-w-0">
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
  const user = useUser().data?.userPublicId ?? "";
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
    if (seed.draftId !== null) void openDraft(seed.draftId);
    else setCompose(seed);
  };

  const closeMessage = () => {
    // Came from the list: step back in history so the back stack stays tidy.
    if ((location.state as { fromList?: boolean } | null)?.fromList) navigate(-1);
    else navigate(`/mail${location.search}`);
  };

  if (rest && id === null) return <Navigate to={`/mail${folderQs(folder)}`} replace />;

  return (
    <Page
      wide
      title="Pasts"
      actions={
        <Button variant="primary" className="pointer-coarse:h-11" onClick={() => setCompose(newSeed())}>
          <PenLine aria-hidden /> Rakstīt
        </Button>
      }
    >
      <FolderTabs folder={folder} />
      {wide ? (
        <div className="grid grid-cols-[minmax(320px,2fr)_minmax(0,3.5fr)] gap-8">
          <div className="-ml-1 max-w-[480px]">
            <MailList folder={folder} selectedId={id} onOpenDraft={openDraft} />
          </div>
          <div className="min-h-[70dvh] border-l pl-8">
            <div className="sticky top-6 max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain">
              {id !== null ? (
                <ReaderPane key={id} id={id} folder={folder} onCompose={onCompose} />
              ) : (
                <Empty title="Izvēlies vēstuli sarakstā." hint="Tā atvērsies šeit. Pa sarakstu var pārvietoties ar bultiņu taustiņiem." />
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          <MailList folder={folder} selectedId={null} onOpenDraft={openDraft} />
          {id !== null && <ReaderModal key={id} id={id} folder={folder} onCompose={onCompose} onClose={closeMessage} />}
        </>
      )}
      {compose && <Compose key={`${compose.messageType}-${compose.draftId}-${compose.previousMessageId}`} seed={compose} onClose={() => setCompose(null)} />}
    </Page>
  );
}
