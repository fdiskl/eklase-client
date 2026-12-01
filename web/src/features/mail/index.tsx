// Pasts (read-only). URLs: /mail?f=<folder>&q=<search> for the list, /mail/<id>?f=… for a message.
// Phone: list and message are separate pages. Desktop (≥900px): list on the left, message on a sheet.
import { useEffect, useRef } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Chevron, Segmented } from "../../ui/Controls";
import { Empty } from "../../ui/States";
import { FOLDERS, folderBySlug, folderQs, type FolderDef } from "./folders";
import { MailList } from "./MailList";
import { MessageView } from "./MessageView";
import { useFolderIds, useFolders } from "./queries";
import { useMedia } from "./useMedia";
import s from "./Mail.module.css";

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
    <div ref={ref} className={s.tabs}>
      <Segmented
        label="Mapes"
        value={folder.slug}
        onChange={(slug) => navigate(`/mail${folderQs(folderBySlug(slug))}`)}
        options={available.map((f) => ({
          value: f.slug,
          label:
            f.slug === "unread" && unreadCount > 0 ? (
              <>
                {f.label} <span className={s.badge}>{unreadCount}</span>
              </>
            ) : (
              f.label
            ),
        }))}
      />
    </div>
  );
}

function BackLink({ folder }: { folder: FolderDef }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [sp] = useSearchParams();
  const fromList = (location.state as { fromList?: boolean } | null)?.fromList;
  const qs = sp.toString();
  return (
    <Link
      to={`/mail${qs ? `?${qs}` : ""}`}
      className={s.back}
      onClick={(e) => {
        // Came from the list: step back in history so the back stack stays tidy.
        if (fromList) {
          e.preventDefault();
          navigate(-1);
        }
      }}
    >
      <Chevron dir="left" />
      {folder.label}
    </Link>
  );
}

export default function Mail() {
  const params = useParams();
  const [sp] = useSearchParams();
  const wide = useMedia("(min-width: 900px)");
  const rest = (params["*"] ?? "").replace(/\/+$/, "");
  const folder = folderBySlug(sp.get("f"));
  const id = /^\d+$/.test(rest) ? Number(rest) : null;

  // Phone: a message is its own page — start at the top and move focus to its heading.
  useEffect(() => {
    if (id === null || wide) return;
    window.scrollTo(0, 0);
    const t = setTimeout(() => document.getElementById("msg-subject")?.focus({ preventScroll: true }), 0);
    return () => clearTimeout(t);
  }, [id, wide]);

  if (rest && id === null) return <Navigate to={`/mail${folderQs(folder)}`} replace />;

  if (!wide && id !== null) {
    return (
      <div className={s.phoneReader}>
        <nav className={s.backBar} aria-label="Atpakaļ">
          <BackLink folder={folder} />
        </nav>
        <div className={s.sheetPage}>
          <MessageView id={id} folder={folder} primary />
        </div>
      </div>
    );
  }

  return (
    <div className={s.wrap}>
      <header className={s.header}>
        <h1>Pasts</h1>
        <FolderTabs folder={folder} />
      </header>
      {wide ? (
        <div className={s.split}>
          <MailList folder={folder} selectedId={id} />
          <div className={s.reader}>
            {id !== null ? (
              <MessageView key={id} id={id} folder={folder} primary={false} />
            ) : (
              <Empty title="Izvēlies vēstuli sarakstā." hint="Tā atvērsies šeit. Pa sarakstu var pārvietoties ar bultiņu taustiņiem." />
            )}
          </div>
        </div>
      ) : (
        <MailList folder={folder} selectedId={null} />
      )}
    </div>
  );
}
