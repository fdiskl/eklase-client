import { useEffect, useLayoutEffect, useMemo, useRef, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { plural } from "../../lib/format";
import { Button } from "../../ui/Controls";
import { Ruled } from "../../ui/List";
import { Empty, ErrorState, Loading } from "../../ui/States";
import type { FolderDef } from "./folders";
import { Avatar } from "./Avatar";
import { inlineRecipients, isSystem, isUnread, listDate, person, preview } from "./format";
import { useFolderIds, useFolderMessages } from "./queries";
import type { MailMessage } from "./types";
import s from "./Mail.module.css";

/** Who the row is about: the sender, or the recipients in Sent/Drafts. */
function counterpart(m: MailMessage, folder: FolderDef): string {
  if (folder.slug === "sent" || folder.slug === "drafts") {
    const r = inlineRecipients(m);
    if (!r.length) return folder.slug === "drafts" ? "Bez adresāta" : "Adresāti paslēpti";
    const first = person(r[0].name).name;
    return r.length > 1 ? `${first} un vēl ${r.length - 1}` : first;
  }
  if (isSystem(m)) return "E-klase";
  return person(m.authorName).name || "Nezināms sūtītājs";
}

const Clip = () => (
  <svg className={s.clip} aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M21 12.5l-8.5 8.5a5.5 5.5 0 01-7.8-7.8l9-9a3.7 3.7 0 015.2 5.2l-9 9a1.8 1.8 0 01-2.6-2.6l8.3-8.3" />
  </svg>
);

/** Whose initials the row shows. */
function avatarName(m: MailMessage, folder: FolderDef): string {
  if (folder.slug === "sent" || folder.slug === "drafts") {
    const r = inlineRecipients(m);
    return r.length ? person(r[0].name).name : "?";
  }
  return isSystem(m) ? "E-klase" : person(m.authorName).name || "?";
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

// Remember the phone list's scroll position across opening a message and coming back.
let savedScroll: { key: string; y: number; id: number } | null = null;

export function MailList({ folder, selectedId }: { folder: FolderDef; selectedId: number | null }) {
  const [sp, setSp] = useSearchParams();
  const search = sp.get("q") ?? "";
  const ids = useFolderIds(folder.type);
  const list = useFolderMessages(folder.type, ids.data);
  const listRef = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  const items: Item[] = useMemo(
    () =>
      (list.data?.pages.flat() ?? []).map((m) => ({
        m,
        who: counterpart(m, folder),
        face: avatarName(m, folder),
        to: (folder.slug === "sent" || folder.slug === "drafts") && inlineRecipients(m).length > 0,
        subject: m.subject?.trim() || "Bez tēmas",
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

  // Phone: restore scroll and focus the row we came back from.
  const scrollKey = `${folder.slug}`;
  const ready = !!list.data;
  useLayoutEffect(() => {
    if (!ready || selectedId !== null) return;
    if (savedScroll?.key === scrollKey) {
      window.scrollTo(0, savedScroll.y);
      listRef.current?.querySelector<HTMLElement>(`[data-id="${savedScroll.id}"]`)?.focus({ preventScroll: true });
    }
    savedScroll = null;
  }, [ready]);

  // While searching, load the rest of the folder on request (20 per request, like the official app).
  const loadAll = async () => {
    let r = await fetchNextPage();
    while (r.hasNextPage && !r.isError) r = await r.fetchNextPage();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const links = Array.from(listRef.current?.querySelectorAll<HTMLElement>("a[data-id]") ?? []);
    if (!links.length) return;
    const i = links.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? links.length - 1 : e.key === "ArrowDown" ? Math.min(links.length - 1, i + 1) : Math.max(0, i - 1);
    e.preventDefault();
    links[next].focus();
  };

  const qs = sp.toString();
  const total = ids.data?.length ?? 0;
  const loaded = items.length;

  return (
    <div className={s.listPane}>
      <div className={s.searchBox}>
        <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Meklēt pēc sūtītāja, tēmas vai teksta"
          aria-label="Meklēt vēstulēs"
          enterKeyHint="search"
        />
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
            <p className={s.searchNote} role="status">
              {shown.length ? plural(shown.length, "atrasta vēstule", "atrastas vēstules") : "Nekas netika atrasts"}
              {loaded < total ? ` starp ${loaded} ielādētajām no ${total}.` : "."}
            </p>
          )}
          {shown.length > 0 && (
            <div ref={listRef} onKeyDown={onKeyDown}>
              <Ruled>
                {shown.map(({ m, who, face, to, subject, text }) => {
                  const unread = isUnread(m);
                  const sel = m.id === selectedId;
                  const files = m.attachments?.length ?? 0;
                  return (
                    <li key={m.id} className={[s.row, unread && s.unread, sel && s.selected].filter(Boolean).join(" ")}>
                      <Link
                        to={`/mail/${m.id}${qs ? `?${qs}` : ""}`}
                        state={{ fromList: true }}
                        data-id={m.id}
                        className={s.rowLink}
                        aria-current={sel ? "page" : undefined}
                        onClick={() => (savedScroll = { key: scrollKey, y: window.scrollY, id: m.id })}
                      >
                        <Avatar name={face} />
                        <span className={s.rowMain}>
                        <span className={s.rowTop}>
                          <span className={s.who}>
                            {unread && <span className="visually-hidden">Nelasīta. </span>}
                            {to && <span className={s.to}>Kam </span>}
                            {who}
                          </span>
                          <time className={s.rowDate} dateTime={m.timeCreated}>
                            {listDate(m.timeCreated)}
                          </time>
                        </span>
                        <span className={s.rowSubject}>
                          <span className={s.subjectText}>{subject}</span>
                          {files > 0 && (
                            <>
                              <Clip />
                              <span className="visually-hidden">{plural(files, "pielikums", "pielikumi")}</span>
                            </>
                          )}
                        </span>
                        {text && <span className={s.preview}>{text}</span>}
                        </span>
                        {unread && <span className={s.dot} aria-hidden />}
                      </Link>
                    </li>
                  );
                })}
              </Ruled>
            </div>
          )}
          {hasNextPage && (
            <div ref={sentinel} className={s.more}>
              {needle ? (
                <Button onClick={loadAll} disabled={isFetchingNextPage}>
                  {isFetchingNextPage ? "Meklē…" : "Meklēt visās vēstulēs"}
                </Button>
              ) : (
                <Button onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
                  {isFetchingNextPage ? "Ielādē…" : "Rādīt vēl"}
                </Button>
              )}
              <span className={s.count}>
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
