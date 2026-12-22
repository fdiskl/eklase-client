import { ExternalLink } from "lucide-react";
import { dayMonthShort, fullDate, relativeDay, stripHtml, time } from "../../lib/format";
import { Mark } from "../../ui/Controls";
import { Page, Section } from "../../ui/Page";
import { Rich } from "../../ui/Rich";
import { Empty, ErrorState, Loading } from "../../ui/States";
import { isAhead, isOpen, useMeetings, useNews, useSurveys, type Meeting } from "./data";

const OFFICIAL = "https://family.e-klase.lv/";

function Out({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary hover:underline">
      {children}
      <ExternalLink aria-hidden size={15} />
      <span className="sr-only">(atveras jaunā cilnē)</span>
    </a>
  );
}

/** A meeting's own address, when it opens without E-klase's one-time sign-in link. */
const direct = (m: Meeting) => (!m.isSingleSignOn && /^https?:\/\//.test(m.url ?? "") ? m.url! : null);

/** School news, surveys and video meetings. Read only: answering happens in E-klase. */
export default function News() {
  const news = useNews();
  const surveys = useSurveys();
  const meetings = useMeetings();
  const all = [news, surveys, meetings];
  const failed = all.find((q) => q.isError);
  const open = (surveys.data ?? []).filter(isOpen);
  const ahead = (meetings.data ?? []).filter(isAhead).sort((a, b) => (a.timePeriod?.from ?? "").localeCompare(b.timePeriod?.from ?? ""));
  const items = [...(news.data ?? [])].sort((a, b) => Number(!!b.isImportant) - Number(!!a.isImportant) || (b.lastModificationDate ?? "").localeCompare(a.lastModificationDate ?? ""));
  const nothing = !items.length && !open.length && !ahead.length;

  return (
    <Page title="Skolas ziņas">
      {failed && <ErrorState error={failed.error} retry={() => Promise.all(all.filter((q) => q.isError).map((q) => q.refetch()))} />}
      {nothing && all.some((q) => q.isPending) ? (
        <Loading lines={6} />
      ) : nothing ? (
        !failed && <Empty title="Skola šeit neko nav ielikusi." hint="Te parādīsies skolas ziņas, aptaujas un videotikšanās." />
      ) : (
        <div className="grid gap-10">
          {ahead.length > 0 && (
            <Section title="Videotikšanās" count={ahead.length}>
              <ul className="divide-y">
                {ahead.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-6 py-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{stripHtml(m.subject?.text) || "Videotikšanās"}</p>
                      <p className="text-sm text-muted-foreground">
                        {[m.timePeriod && `${relativeDay(m.timePeriod.from)}, ${time(m.timePeriod.from)}–${time(m.timePeriod.to)}`, [m.organizer?.firstName, m.organizer?.lastName].filter(Boolean).join(" ")].filter(Boolean).join(", ")}
                      </p>
                    </div>
                    <Out href={direct(m) ?? OFFICIAL}>{direct(m) ? "Pievienoties" : "Atvērt E-klasē"}</Out>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {open.length > 0 && (
            <Section title="Aptaujas" count={open.length}>
              <ul className="divide-y">
                {open.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-6 py-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{s.title || "Aptauja"}</p>
                      <p className="text-sm text-muted-foreground">{[s.authorName, s.timeEnded && `līdz ${dayMonthShort(s.timeEnded)}`].filter(Boolean).join(", ")}</p>
                    </div>
                    <Out href={OFFICIAL}>Aizpildīt E-klasē</Out>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {items.length > 0 && (
            <Section title="Ziņas" count={items.length}>
              <ul className="divide-y">
                {items.map((n, i) => (
                  <li key={n.id ?? i} className="grid gap-1.5 py-5">
                    <h3 className="text-lg">{n.isImportant ? <Mark>{n.title || "Svarīgi"}</Mark> : n.title || "Ziņa"}</h3>
                    {n.lastModificationDate && <p className="text-sm text-muted-foreground">{fullDate(n.lastModificationDate)}</p>}
                    <Rich html={n.body} attachments={n.attachments} className="max-w-[70ch]" />
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      )}
    </Page>
  );
}
