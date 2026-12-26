import { SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { recordWeeks } from "../../lib/changes";
import { addDays, fullDate, isoDate, parseDate, sameDay, startOfDay, startOfWeek } from "../../lib/format";
import { useBells } from "../../lib/local";
import { useUser } from "../../lib/queries";
import { Button } from "../../ui/Controls";
import { Page } from "../../ui/Page";
import { ErrorState, Loading } from "../../ui/States";
import { isSchoolDay, useTestSchedules, useWeek } from "../diary/data";
import { LessonSheet } from "../diary/LessonSheet";
import { homeworkByDue, useNow } from "../diary/plan";
import type { OpenLesson } from "../diary/types";
import { GradeSheet } from "../grades/GradeSheet";
import { focusDay } from "./focus";
import { Board } from "./layout/Board";
import { TodayContext } from "./layout/context";
import { AddBlock, BlockSettings, EditBar, LayoutSettings } from "./layout/Editor";
import { blockDef } from "./layout/registry";
import { cloneBlock, getLayout, isCustomized, newBlock, resetLayout, setLayout, updateBlock, useLayout } from "./layout/store";
import type { TodayData } from "./layout/types";

/** Today: a board of blocks the user arranges (Pielāgot). Loads the diary weeks once and shares them with the blocks. */
export default function Today() {
  const now = useNow();
  const bells = useBells();
  const monday = startOfWeek(now);
  const lastWeekQuery = useWeek(addDays(monday, -7));
  const lastWeek = lastWeekQuery.data;
  const thisWeek = useWeek(monday);
  const nextWeek = useWeek(addDays(monday, 7));
  const schedule = useTestSchedules().data;
  const [open, setOpen] = useState<OpenLesson | null>(null);
  const layout = useLayout();
  const [editing, setEditing] = useState(false);
  const [settings, setSettings] = useState<string | null>(null);
  const [panel, setPanel] = useState<"add" | "layout" | null>(null);

  // Keep track of what changes in these weeks, for "Kas mainījies". Not for past years: nothing happens there.
  const user = useUser().data;
  const who = user && !user.isArchived ? `${user.userPublicId}-${user.class.id}` : null;
  const key = isoDate(monday);
  const loaded = [lastWeekQuery, thisWeek, nextWeek];
  useEffect(() => {
    if (!who) return;
    const first = parseDate(`${key}T00:00:00`);
    recordWeeks(who, loaded.flatMap((q, i) => (q.data ? [{ monday: isoDate(addDays(first, (i - 1) * 7)), days: q.data, t: q.dataUpdatedAt }] : [])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who, key, ...loaded.map((q) => q.dataUpdatedAt)]);

  const days = useMemo(() => [...(thisWeek.data ?? []), ...(nextWeek.data ?? [])], [thisWeek.data, nextWeek.data]);
  const due = useMemo(() => homeworkByDue(days), [days]);
  const todayDay = thisWeek.data?.find((d) => sameDay(parseDate(d.date), now));
  const nextSchool = days.find((d) => startOfDay(parseDate(d.date)) > startOfDay(now) && isSchoolDay(d));
  // Wait for next week too when this week has no further school day.
  const ready = thisWeek.isSuccess && (!!nextSchool || nextWeek.isSuccess || nextWeek.isError);

  const day = focusDay(todayDay && isSchoolDay(todayDay) ? todayDay : undefined, nextSchool, bells, now);
  const data: TodayData = {
    now,
    days,
    lastWeek: lastWeek ?? [],
    schedule,
    due,
    day,
    // What's still ahead: from today while school's on, otherwise from tomorrow.
    from: startOfDay(day && day === todayDay ? now : addDays(now, 1)),
    schoolDays: [...(lastWeek ?? []), ...days].filter(isSchoolDay),
    onOpen: setOpen,
  };

  const remove = (id: string) => {
    const before = getLayout();
    const at = before.blocks.findIndex((b) => b.id === id);
    const gone = before.blocks[at];
    if (!gone) return;
    setLayout({ ...before, blocks: before.blocks.filter((b) => b.id !== id) });
    setSettings(null);
    // Put just this block back where it was, keeping whatever changed since.
    const undo = () => {
      const l = getLayout();
      if (l.blocks.some((b) => b.id === id)) return;
      setLayout({ ...l, blocks: [...l.blocks.slice(0, at), gone, ...l.blocks.slice(at)] });
    };
    toast(`Noņemts: ${gone.title || blockDef(gone.type)?.name || "bloks"}`, { action: { label: "Atsaukt", onClick: undo } });
  };
  const reset = () => {
    if (!isCustomized()) return void toast("Jau ir sākotnējais izkārtojums");
    const before = getLayout();
    resetLayout();
    toast("Sākotnējais izkārtojums atjaunots", { action: { label: "Atsaukt", onClick: () => setLayout(before) } });
  };
  const editingBlock = layout.blocks.find((b) => b.id === settings) ?? null;

  return (
    <TodayContext.Provider value={data}>
      <Page
        // The longest heading in the app: shrink it on narrow phones so it keeps to one line beside the button.
        title={<span className="text-[length:min(1em,6.6vw)]">{fullDate(now)}</span>}
        actions={
          !editing && (
            <Button variant="icon" className="pointer-coarse:size-11" aria-label="Pielāgot sākumlapu" title="Pielāgot" onClick={() => setEditing(true)}>
              <SlidersHorizontal aria-hidden size={19} />
            </Button>
          )
        }
      >
        {editing && <EditBar onAdd={() => setPanel("add")} onLayout={() => setPanel("layout")} onReset={reset} onDone={() => setEditing(false)} />}
        {thisWeek.isError && <ErrorState error={thisWeek.error} retry={() => thisWeek.refetch()} />}
        {!thisWeek.isError && !ready && <Loading lines={8} />}
        {ready && (
          <>
            <Board layout={layout} editing={editing} onChange={setLayout} onSettings={setSettings} onRemove={remove} />
            {editing && (
              <button type="button" className="mt-6 flex min-h-16 w-full items-center justify-center gap-2 rounded-xl font-semibold text-muted-foreground ring-2 ring-border ring-dashed hover:bg-accent hover:text-foreground" onClick={() => setPanel("add")}>
                Pievienot bloku
              </button>
            )}
            {!layout.blocks.length && !editing && (
              <p className="text-muted-foreground">
                Sākumlapā nav neviena bloka.{" "}
                <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setEditing(true)}>
                  Pielāgot
                </button>
              </p>
            )}
          </>
        )}
        <BlockSettings
          block={editingBlock}
          columns={layout.columns}
          onChange={(patch) => settings && setLayout(updateBlock(getLayout(), settings, patch))}
          onClose={() => setSettings(null)}
          onRemove={() => settings && remove(settings)}
          onDuplicate={() => {
            if (!editingBlock) return;
            const l = getLayout();
            const copy = cloneBlock(editingBlock);
            const at = l.blocks.findIndex((b) => b.id === editingBlock.id) + 1;
            setLayout({ ...l, blocks: [...l.blocks.slice(0, at), copy, ...l.blocks.slice(at)] });
            setSettings(copy.id);
          }}
        />
        <AddBlock
          open={panel === "add"}
          present={new Set(layout.blocks.map((b) => b.type))}
          onClose={() => setPanel(null)}
          onAdd={(d) => {
            const b = newBlock(d.type, d.variants[0].id, d.span);
            const l = getLayout();
            setLayout({ ...l, blocks: [...l.blocks, b] });
            setPanel(null);
            setEditing(true);
            setSettings(b.id);
          }}
        />
        <LayoutSettings
          open={panel === "layout"}
          layout={layout}
          onChange={setLayout}
          onClose={() => setPanel(null)}
          onPreset={(p) => {
            const before = getLayout();
            setLayout(p.make());
            toast(`Izkārtojums: ${p.name}`, { action: { label: "Atsaukt", onClick: () => setLayout(before) } });
          }}
        />
        <LessonSheet open={open} onClose={() => setOpen(null)} />
        <GradeSheet />
      </Page>
    </TodayContext.Provider>
  );
}
