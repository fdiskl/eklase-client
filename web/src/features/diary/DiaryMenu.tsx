import { CalendarPlus, Ellipsis, Image } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { isoDate } from "../../lib/format";
import { useBells } from "../../lib/local";
import { useUser } from "../../lib/queries";
import { inTelegram } from "../../lib/telegram";
import { CalendarModal } from "../calendar/CalendarModal";
import { lessonEvents } from "../calendar/sync";
import { realLessons } from "./data";
import type { DiaryDay, TestScheduleDay } from "./types";
import { WeekShare } from "./WeekShare";

/** What can be done with the week on screen: a picture to share or print, or lessons in the user's calendar. */
export function DiaryMenu({ monday, days, schedule }: { monday: Date; days?: DiaryDay[]; schedule?: TestScheduleDay[] }) {
  const bells = useBells();
  const [sharing, setSharing] = useState(false);
  const empty = !days?.some((d) => realLessons(d).some((l) => l.lessonNumber != null));
  const archived = !!useUser().data?.isArchived;
  const [calendar, setCalendar] = useState(false);
  const events = calendar && days ? lessonEvents(days, schedule, bells) : [];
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
          {!(archived && inTelegram()) && (
            <DropdownMenuItem className={item} disabled={archived && empty} onSelect={() => setCalendar(true)}>
              <CalendarPlus aria-hidden />
              Stundas manā kalendārā
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <WeekShare open={sharing} onClose={() => setSharing(false)} days={days} schedule={schedule} />
      <CalendarModal kind="lessons" open={calendar} onClose={() => setCalendar(false)} once={{ events, file: `stundas-${isoDate(monday)}.ics` }} sync={!archived} />
    </>
  );
}
