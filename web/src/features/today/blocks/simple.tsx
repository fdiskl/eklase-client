import { ExternalLink, Link2, StickyNote } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { ek } from "../../../lib/api";
import type { Link, Links } from "../../profile/types";
import type { BlockDef, BlockProps } from "../layout/types";
import { LIST, Module, ROW } from "../Module";
import { Nothing } from "./shared";

// ---------------------------------------------------------------- note

function Note({ block, opt, editing }: BlockProps) {
  const paragraphs = opt<string>("text").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (!paragraphs.length) return <Nothing editing={editing} title="Piezīme" text="Uzraksti piezīmi bloka iestatījumos." />;
  return (
    <Module title="Piezīme">
      <div className={cn("grid gap-2 py-3 leading-relaxed", block.variant === "sticky" && "mt-3 rounded-lg bg-urgent/20 px-4 py-3 ring-1 ring-urgent/40")}>
        {paragraphs.map((p, i) => (
          <p key={i} className="whitespace-pre-line">
            {p}
          </p>
        ))}
      </div>
    </Module>
  );
}

export const NOTE_BLOCK: BlockDef = {
  type: "note",
  name: "Piezīme",
  description: "Tava paša īsa piezīme uz tāfeles.",
  icon: StickyNote,
  span: 1,
  multiple: true,
  variants: [
    { id: "plain", name: "Vienkārša", description: "Teksts bez fona" },
    { id: "sticky", name: "Uzlīme", description: "Teksts izcelts ar marķiera krāsu" },
  ],
  options: [{ key: "text", label: "Teksts", kind: "text", multiline: true, default: "", placeholder: "Ko neaizmirst?", hint: "Tukša rindiņa sāk jaunu rindkopu." }],
  Component: Note,
};

// ---------------------------------------------------------------- links

/** Lines of "Nosaukums | https://…"; a bare address names itself. Only web, mail and phone links. */
export function parseLinks(text: string): Link[] {
  return text.split("\n").flatMap((raw) => {
    const [a, ...rest] = raw.split("|");
    const [name, addr] = rest.length ? [a.trim(), rest.join("|").trim()] : ["", a.trim()];
    if (!addr) return [];
    const url = /^(https?:|mailto:|tel:)/i.test(addr) ? addr : /^[\w-]+(\.[\w-]+)+(\/|$)/.test(addr) ? `https://${addr}` : "";
    return url ? [{ name: name || host(url) || url, url, isSingleSignOn: false }] : [];
  });
}

function host(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function QuickLinks({ block, opt, editing }: BlockProps) {
  const school = opt<boolean>("school");
  // Same query as the profile page, so it's usually already loaded.
  const q = useQuery({ queryKey: ["profile", "links"], queryFn: () => ek<Links>("/links"), staleTime: 30 * 60_000, enabled: school });
  const own = parseLinks(opt<string>("links"));
  const fromSchool = school ? [...(q.data?.schoolLinks ?? []), ...(q.data?.remoteSystemsLinks ?? []).filter((x) => !x.isSingleSignOn)] : [];
  const links = [...own, ...fromSchool.map((x) => ({ ...x, name: x.name.trim() }))];
  if (!links.length) return <Nothing editing={editing} title="Saites" text="Pievieno saites bloka iestatījumos, katru jaunā rindā: Nosaukums | https://…" />;
  const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

  if (block.variant === "list")
    return (
      <Module title="Saites">
        <ul className={LIST}>
          {links.map((x) => (
            <li key={x.url + x.name}>
              <a href={x.url} {...ext} className={cn(ROW, "min-h-12")}>
                <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{x.name}</span>
                <span className="hidden max-w-[40%] truncate text-sm text-muted-foreground sm:inline">{host(x.url)}</span>
                <ExternalLink aria-hidden size={16} className="shrink-0 text-muted-foreground" />
              </a>
            </li>
          ))}
        </ul>
      </Module>
    );
  return (
    <Module title="Saites">
      <ul className="flex flex-wrap gap-2 py-3">
        {links.map((x) => (
          <li key={x.url + x.name} className="min-w-0 max-w-full">
            <a href={x.url} {...ext} className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full bg-card px-4 font-semibold ring-1 ring-border hover:bg-accent">
              <span className="truncate">{x.name}</span>
              <ExternalLink aria-hidden size={14} className="shrink-0 text-muted-foreground" />
            </a>
          </li>
        ))}
      </ul>
    </Module>
  );
}

export const LINKS_BLOCK: BlockDef = {
  type: "links",
  name: "Saites",
  description: "Ātrās saites uz tavām un skolas lapām.",
  icon: Link2,
  span: 1,
  variants: [
    { id: "buttons", name: "Pogas", description: "Saites pa rindām kā pogas" },
    { id: "list", name: "Saraksts", description: "Katra saite savā rindā" },
  ],
  options: [
    { key: "links", label: "Saites", kind: "text", multiline: true, default: "", placeholder: "Nosaukums | https://…", hint: "Katra saite jaunā rindā: Nosaukums | https://adrese" },
    { key: "school", label: "Pievienot skolas saites", kind: "toggle", default: false, hint: "No E-klases profila" },
  ],
  Component: QuickLinks,
};
