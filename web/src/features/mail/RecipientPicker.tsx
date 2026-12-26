import { Check, ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useUser } from "../../lib/queries";
import { plural } from "../../lib/format";
import { ErrorState, Loading } from "../../ui/States";
import { dedupe } from "./letter";
import { person } from "./format";
import { useRecipientGroups } from "./queries";
import type { DraftRecipient, GroupMember } from "./types";

/** Case and diacritics don't matter when searching: "berzina" finds "Bērziņa". */
const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("lv");

const same = (a: { id: number }, b: { id: number }) => String(a.id) === String(b.id);

interface Props {
  value: DraftRecipient[];
  onChange: (v: DraftRecipient[]) => void;
  invalid?: boolean;
  disabled?: boolean;
}

/** "Kam": chips plus a searchable list of groups and their members. */
export function RecipientPicker({ value, onChange, invalid, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [groupId, setGroupId] = useState<number | null>(null);
  const year = useUser().data?.studyYearId;
  const { groups, members } = useRecipientGroups(year);

  const list = (groups.data ?? []).map((g, i) => ({ ...g, q: members[i] }));
  const group = list.find((g) => g.id === groupId);
  const needle = plain(search.trim());
  const matches = (m: GroupMember) => plain(`${m.lastName} ${m.firstName} ${m.lastName} ${m.description ?? ""}`).includes(needle);
  const shown = group ? [group] : needle ? list : [];
  const anyPending = shown.some((g) => g.q?.isPending);

  const toggle = (m: GroupMember, gid: number) =>
    onChange(
      value.some((r) => same(r, m))
        ? value.filter((r) => !same(r, m))
        : dedupe([...value, { id: m.id, groupId: gid, name: `${m.firstName} ${m.lastName}`, description: m.description ?? "" }]),
    );
  const go = (id: number | null) => {
    setGroupId(id);
    setSearch("");
  };

  return (
    <div className="flex min-h-9 min-w-0 flex-1 flex-wrap items-center gap-1.5 pointer-coarse:min-h-11">
      {value.map((r) => (
        <span key={r.id} className="inline-flex max-w-full items-center rounded-md bg-muted pl-2.5 text-sm">
          <span className="truncate" title={r.description || undefined}>
            {person(r.name).name}
          </span>
          <button
            type="button"
            disabled={disabled}
            className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:text-foreground pointer-coarse:size-11"
            aria-label={`Noņemt: ${person(r.name).name}`}
            onClick={() => onChange(value.filter((x) => !same(x, r)))}
          >
            <X aria-hidden size={14} />
          </button>
        </span>
      ))}
      <Popover
        modal
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) go(null);
        }}
      >
        <PopoverTrigger asChild>
          <Button id="mail-to" type="button" variant="ghost" size="sm" disabled={disabled} aria-invalid={invalid} aria-describedby={invalid ? "mail-to-error" : undefined} className={cn("text-primary pointer-coarse:h-11", !value.length && "-ml-2.5")}>
            <Plus aria-hidden />
            {value.length ? "Pievienot" : "Izvēlēties adresātus"}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" collisionPadding={12} className="flex max-h-(--radix-popover-content-available-height) w-[min(420px,calc(100vw-2rem))] flex-col p-0">
          <Command
            shouldFilter={false}
            className="min-h-0"
            onKeyDown={(e) => {
              if (groupId !== null && !search && e.key === "Backspace") go(null);
            }}
          >
            <CommandInput value={search} onValueChange={setSearch} placeholder={group ? `Meklēt: ${group.name}` : "Meklēt pēc vārda vai priekšmeta"} aria-label="Meklēt adresātus" className="text-base md:text-sm pointer-coarse:h-11" />
            <CommandList className="max-h-[min(340px,50dvh)] min-h-0 flex-1 overscroll-contain">
              {groups.isPending ? (
                <div className="p-4">
                  <Loading lines={4} />
                </div>
              ) : groups.isError ? (
                <div className="p-4">
                  <ErrorState error={groups.error} retry={() => groups.refetch()} />
                </div>
              ) : list.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">E-klase nepiedāvā nevienu adresātu.</p>
              ) : (
                <>
                  {group && (
                    <CommandItem value="back" onSelect={() => go(null)} className="m-1 min-h-9 font-medium pointer-coarse:min-h-11">
                      <ChevronLeft aria-hidden /> Visas grupas
                    </CommandItem>
                  )}
                  {!group && !needle && (
                    <CommandGroup heading="Grupas">
                      {list.map((g) => {
                        const picked = g.q?.data?.filter((m) => value.some((r) => same(r, m))).length ?? 0;
                        return (
                          <CommandItem key={g.id} value={`g${g.id}`} onSelect={() => go(g.id)} className="min-h-10 pointer-coarse:min-h-11">
                            <span className="min-w-0 flex-1">{g.name}</span>
                            <span className="shrink-0 text-muted-foreground">
                              {picked > 0 ? `${picked % 10 === 1 && picked % 100 !== 11 ? "izvēlēts" : "izvēlēti"} ${picked} no ${g.q?.data?.length}` : g.q?.data ? plural(g.q.data.length, "adresāts", "adresāti") : ""}
                            </span>
                            <ChevronRight aria-hidden />
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  )}
                  {shown.map((g) => {
                    const found = g.q?.data?.filter(matches) ?? [];
                    if (g.q?.isError) return <ErrorState key={g.id} error={g.q.error} retry={() => g.q.refetch()} />;
                    if (!found.length) return null;
                    return (
                      <CommandGroup key={g.id} heading={g.name}>
                        {found.map((m) => {
                          const on = value.some((r) => same(r, m));
                          return (
                            <CommandItem key={m.id} value={`g${g.id}-${m.id}`} onSelect={() => toggle(m, g.id)} className="min-h-10 pointer-coarse:min-h-11">
                              <span className="min-w-0 flex-1">
                                <span className="block truncate">
                                  {m.lastName} {m.firstName}
                                </span>
                                {m.description && <span className="block truncate text-xs text-muted-foreground">{m.description}</span>}
                              </span>
                              {on && (
                                <>
                                  <Check aria-hidden className="text-primary" />
                                  <span className="sr-only">izvēlēts</span>
                                </>
                              )}
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    );
                  })}
                  {anyPending ? (
                    <div className="p-4">
                      <Loading lines={3} />
                    </div>
                  ) : (
                    shown.length > 0 && !shown.some((g) => g.q?.isError || g.q?.data?.some(matches)) && (
                      <p className="p-6 text-center text-sm text-muted-foreground">Neviens netika atrasts.</p>
                    )
                  )}
                </>
              )}
            </CommandList>
          </Command>
          <div className="flex shrink-0 items-center justify-between gap-2 border-t p-2 pl-3 text-sm">
            <span className="text-muted-foreground" role="status">
              {value.length ? plural(value.length, "adresāts izvēlēts", "adresāti izvēlēti") : "Neviens nav izvēlēts"}
            </span>
            <Button type="button" size="sm" className="pointer-coarse:h-11" onClick={() => setOpen(false)}>
              Gatavs
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
