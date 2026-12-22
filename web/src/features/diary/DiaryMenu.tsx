import { CalendarPlus, Ellipsis, Image } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { isoDate, plural } from "../../lib/format";
import { saveIcs } from "../../lib/ics";
import { useBells } from "../../lib/local";
import { inTelegram } from "../../lib/telegram";
import { isTestLesson, realLessons, roomLabel, scheduledTestFor, topicText } from "./data";
import type { DiaryDay, TestScheduleDay } from "./types";
import { WeekShare } from "./WeekShare";

/** What can be done with the week on screen: a picture to share or print, or its lessons as calendar events. */
export function DiaryMenu({ monday, days, schedule }: { monday: Date; days?: DiaryDay[]; schedule?: TestScheduleDay[] }) {
  const bells = useBells();
  const [sharing, setSharing] = useState(false);
  const empty = !days?.some((d) => realLessons(d).some((l) => l.lessonNumber != null));
  const save = () => {
    const events = (days ?? []).flatMap((d) =>
      realLessons(d).flatMap((l) => {
        const times = l.lessonNumber != null ? bells[l.lessonNumber] : undefined;
        // Without a time it would be a whole-day event: more noise than help.
        if (!times) return [];
        const test = isTestLesson(l, scheduledTestFor(schedule, d.date, l));
        return [{ key: `lesson|${d.date.slice(0, 10)}|${l.lessonNumber}|${l.classJournalName}`, title: test ? `${l.classJournalName} (pārbaudes darbs)` : l.classJournalName, date: d.date, times, location: roomLabel(l), notes: topicText(l) || undefined }];
      }),
    );
    if (!events.length) return void toast.error("Šai nedēļai nav stundu ar laikiem");
    saveIcs(events, `stundas-${isoDate(monday)}.ics`);
    toast.success(`Failā ir ${plural(events.length, "stunda", "stundas")}`, { description: "Atver to, lai pievienotu savam kalendāram." });
  };
  const item = "min-h-11 gap-3 pr-3";
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-11 text-muted-foreground" aria-label="Nedēļas iespējas" title="Dalīties, drukāt, pievienot kalendāram">
            <Ellipsis aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem className={item} disabled={empty} onSelect={() => setSharing(true)}>
            <Image aria-hidden />
            Dalīties vai drukāt
          </DropdownMenuItem>
          {!inTelegram() && (
            <DropdownMenuItem className={item} disabled={empty} onSelect={save}>
              <CalendarPlus aria-hidden />
              Stundas kalendāram (.ics)
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <WeekShare open={sharing} onClose={() => setSharing(false)} days={days} schedule={schedule} />
    </>
  );
}
