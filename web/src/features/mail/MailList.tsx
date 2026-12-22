import { Paperclip, Search } from "lucide-react";
import { useEffect, useMemo, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { plural } from "../../lib/format";
import { cn } from "@/lib/utils";
import { Button } from "../../ui/Controls";
import { Empty, ErrorState, Loading } from "../../ui/States";
import { Avatar } from "./Avatar";
import type { FolderDef } from "./folders";
import { inlineRecipients, isUnread, listDate, person, preview, sender, subjectOf } from "./format";
import { useFolderIds, useFolderMessages } from "./queries";
import type { MailMessage } from "./types";

/** Sent and Drafts show who the message is to. */
const byRecipient = (folder: FolderDef) => folder.slug === "sent" || folder.slug === "drafts";

/** Who the row is about: the sender, or the recipients in Sent/Drafts. */
function counterpart(m: MailMessage, folder: FolderDef): string {
  if (!byRecipient(folder)) return sender(m).name || "Nezināms sūtītājs";
  const r = inlineRecipients(m);
  if (!r.length) return folder.slug === "drafts" ? "Bez adresāta" : "Adresāti paslēpti";
  const first = person(r[0].name).name;
  return r.length > 1 ? `${first} un vēl ${r.length - 1}` : first;
}

/** Whose initials the row shows. */
function avatarName(m: MailMessage, folder: FolderDef): string {
  if (!byRecipient(folder)) return sender(m).name || "?";
  const r = inlineRecipients(m);
  return r.length ? person(r[0].name).name : "?";
}

interface Item {
  m: MailMessage;
  who: string;
  face: string;
  /** Prefix the name with "Kam" (Sent/Drafts with known recipients). */
  to: boolean;
  subject: string;
  text: string;
}

interface Props {
  folder: FolderDef;
  selectedId: number | null;
  onOpenDraft: (id: number) => void;
  /** Keep the search row on screen while the list scrolls. */
  pinned: boolean;
  /** Shown beside the search. */
  action?: ReactNode;
}

export function MailList({ folder, selectedId, onOpenDraft, pinned, action }: Props) {
  const [sp, setSp] = useSearchParams();
  const search = sp.get("q") ?? "";
  const ids = useFolderIds(folder.type);
  const list = useFolderMessages(folder.type, ids.data);
  const listRef = useRef<HTMLUListElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  const items: Item[] = useMemo(
    () =>
      (list.data?.pages.flat() ?? []).map((m) => ({
        m,
        who: counterpart(m, folder),
        face: avatarName(m, folder),
        to: byRecipient(folder) && inlineRecipients(m).length > 0,
        subject: subjectOf(m),
        text: preview(m),
      })),
    [list.data, folder],
  );

  const needle = search.trim().toLocaleLowerCase("lv");
  const shown = needle ? items.filter((i) => `${i.who}\n${i.m.authorName ?? ""}\n${i.subject}\n${i.text}`.toLocaleLowerCase("lv").includes(needle)) : items;

  const setSearch = (v: string) => {
    const next = new URLSearchParams(sp);
    if (v) next.set("q", v);
    else next.delete("q");
    setSp(next, { replace: true });
  };

  // Infinite scroll while browsing (not while searching — then the button loads more on purpose).
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = list;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage || needle) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && !isFetchingNextPage && fetchNextPage(), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, needle]);

  // While searching, load the rest of the folder on request (20 per request, like the official app).
  const loadAll = async () => {
    let r = await fetchNextPage();
    while (r.hasNextPage && !r.isError) r = await r.fetchNextPage();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-id]") ?? []);
    if (!rows.length) return;
    const i = rows.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? rows.length - 1 : e.key === "ArrowDown" ? Math.min(rows.length - 1, i + 1) : Math.max(0, i - 1);
    e.preventDefault();
    rows[next].focus();
  };

  const qs = sp.toString();
  const total = ids.data?.length ?? 0;
  const loaded = items.length;

  return (
    <div className="min-w-0">
      <div
        className={cn(
          "-mt-2 mb-1 flex items-center gap-2 bg-background py-2",
          pinned && "sticky top-[env(safe-area-inset-top)] z-[9] before:absolute before:inset-x-0 before:bottom-full before:h-[env(safe-area-inset-top)] before:bg-background",
        )}
      >
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden size={17} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Meklēt vēstulēs"
            aria-label="Meklēt pēc sūtītāja, tēmas vai teksta"
            enterKeyHint="search"
            className="h-11 w-full rounded-lg bg-muted pr-3 pl-10 text-ellipsis outline-offset-0 placeholder:text-muted-foreground"
          />
        </div>
        {action}
      </div>

      {ids.isPending || (ids.isSuccess && total > 0 && list.isPending) ? (
        <Loading lines={6} />
      ) : ids.isError ? (
        <ErrorState error={ids.error} retry={() => ids.refetch()} />
      ) : list.isError && !list.data ? (
        <ErrorState error={list.error} retry={() => list.refetch()} />
      ) : total === 0 ? (
        <Empty title={folder.empty} hint={folder.hint} />
      ) : (
        <>
          {needle && (
            <p className="px-3 pb-2 text-sm text-muted-foreground" role="status">
              {shown.length ? plural(shown.length, "atrasta vēstule", "atrastas vēstules") : "Nekas netika atrasts"}
              {loaded < total ? ` starp ${loaded} ielādētajām no ${total}.` : "."}
            </p>
          )}
          {shown.length > 0 && (
            <ul ref={listRef} onKeyDown={onKeyDown} className="grid grid-cols-[minmax(0,1fr)] gap-px">
              {shown.map(({ m, who, face, to, subject, text }) => {
                const unread = isUnread(m);
                const files = m.attachments?.length ?? 0;
                const props = {
                  "data-id": m.id,
                  "aria-current": m.id === selectedId ? ("page" as const) : undefined,
                  className: cn(
                    "relative flex w-full min-w-0 scroll-mt-20 items-start gap-3 rounded-lg py-3 pr-3 pl-3 text-left max-[899px]:pr-1 -outline-offset-2 hover:bg-accent aria-[current]:bg-primary/8",
                    // Highlighter stroke down the margin, like a mark in an exercise book.
                    unread && "before:absolute before:inset-y-3 before:left-0 before:w-1 before:rounded-full before:bg-urgent before:content-['']",
                  ),
                };
                const row = (
                  <>
                    <Avatar name={face} className="mt-0.5" />
                    <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)]">
                      <span className="flex items-baseline gap-3">
                        <span className={cn("min-w-0 flex-1 truncate", unread ? "font-bold" : "font-medium")}>
                          {unread && <span className="sr-only">Nelasīta. </span>}
                          {to && <span className="font-normal text-muted-foreground">Kam: </span>}
                          {who}
                        </span>
                        <time className={cn("shrink-0 text-[0.8125rem] tabular-nums", unread ? "font-semibold" : "text-muted-foreground")} dateTime={m.timeCreated}>
                          {listDate(m.timeCreated)}
                        </time>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className={cn("truncate text-sm", unread && "font-semibold")}>{subject}</span>
                        {files > 0 && (
                          <>
                            <Paperclip aria-hidden size={13} className="shrink-0 text-muted-foreground" />
                            <span className="sr-only">{plural(files, "pielikums", "pielikumi")}</span>
                          </>
                        )}
                      </span>
                      {text && <span className="truncate text-[0.8125rem] text-muted-foreground">{text}</span>}
                    </span>
                  </>
                );
                return (
                  <li key={m.id} className="relative after:absolute after:right-3 max-[899px]:after:right-0 after:bottom-0 after:left-16 after:h-px after:bg-border last:after:hidden">
                    {m.draft ? (
                      <button type="button" {...props} onClick={() => onOpenDraft(m.id)}>
                        {row}
                      </button>
                    ) : (
                      <Link to={`/mail/${m.id}${qs ? `?${qs}` : ""}`} state={{ fromList: true }} {...props}>
                        {row}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {hasNextPage && (
            <div ref={sentinel} className="flex items-center gap-3 p-3">
              {needle ? (
                <Button onClick={loadAll} disabled={isFetchingNextPage} className="pointer-coarse:h-11">
                  {isFetchingNextPage ? "Meklē…" : "Meklēt visās vēstulēs"}
                </Button>
              ) : (
                <Button onClick={() => fetchNextPage()} disabled={isFetchingNextPage} className="pointer-coarse:h-11">
                  {isFetchingNextPage ? "Ielādē…" : "Rādīt vēl"}
                </Button>
              )}
              <span className="text-sm text-muted-foreground tabular-nums">
                {loaded} no {total}
              </span>
            </div>
          )}
          {list.isFetchNextPageError && <ErrorState error={list.error} retry={() => fetchNextPage()} />}
        </>
      )}
    </div>
  );
}
