import { useMemo, useState } from "react";
import { addDays, fullDate, parseDate, sameDay, startOfDay, startOfWeek } from "../../lib/format";
import { useBells } from "../../lib/local";
import { Page } from "../../ui/Page";
import { ErrorState, Loading } from "../../ui/States";
import { isSchoolDay, useTestSchedules, useWeek } from "../diary/data";
import { LessonSheet } from "../diary/LessonSheet";
import { homeworkByDue, useNow } from "../diary/plan";
import type { OpenLesson } from "../diary/types";
import { GradeSheet } from "../grades/GradeSheet";
import { focusDay } from "./focus";
import { Homework, useDoneAtOpen } from "./Homework";
import { Day, Grades, Notices, Tests } from "./modules";
import { upcomingTests } from "./upcoming";

const TEST_HORIZON_DAYS = 7;

export default function Today() {
  const now = useNow();
  const bells = useBells();
  const wasDone = useDoneAtOpen();
  const monday = startOfWeek(now);
  const lastWeek = useWeek(addDays(monday, -7)).data;
  const thisWeek = useWeek(monday);
  const nextWeek = useWeek(addDays(monday, 7));
  const schedule = useTestSchedules().data;
  const [open, setOpen] = useState<OpenLesson | null>(null);

  const days = useMemo(() => [...(thisWeek.data ?? []), ...(nextWeek.data ?? [])], [thisWeek.data, nextWeek.data]);
  const due = useMemo(() => homeworkByDue(days), [days]);
  const todayDay = thisWeek.data?.find((d) => sameDay(parseDate(d.date), now));
  const nextSchool = days.find((d) => startOfDay(parseDate(d.date)) > startOfDay(now) && isSchoolDay(d));
  // Wait for next week too when this week has no further school day.
  const ready = thisWeek.isSuccess && (!!nextSchool || nextWeek.isSuccess || nextWeek.isError);

  const day = focusDay(todayDay && isSchoolDay(todayDay) ? todayDay : undefined, nextSchool, bells, now);
  // What's still ahead: from today while school's on, otherwise from tomorrow.
  const from = startOfDay(day && day === todayDay ? now : addDays(now, 1));
  const homework = [...due.values()].flat().filter((x) => parseDate(`${x.date}T00:00:00`) >= from);
  const tests = upcomingTests(days, schedule ?? [], due, from, addDays(startOfDay(now), TEST_HORIZON_DAYS + 1));

  return (
    <Page title={fullDate(now)}>
      {thisWeek.isError && <ErrorState error={thisWeek.error} retry={() => thisWeek.refetch()} />}
      <div className="grid gap-x-14 min-[900px]:grid-cols-2">
        <div className="min-w-0">
          {!thisWeek.isError && !ready && <Loading lines={5} />}
          {ready &&
            (day ? (
              <Day day={day} schedule={schedule} due={due} onOpen={setOpen} now={now} />
            ) : (
              <p className="mb-10 text-muted-foreground">Nākamajās divās nedēļās stundas nav ierakstītas.</p>
            ))}
        </div>
        <div className="min-w-0">
          {ready && <Homework items={homework} wasDone={wasDone} onOpen={setOpen} now={now} />}
          <Grades now={now} />
          {ready && <Tests tests={tests} onOpen={setOpen} now={now} />}
          {ready && <Notices days={[...(lastWeek ?? []), ...days]} now={now} />}
        </div>
      </div>
      <LessonSheet open={open} onClose={() => setOpen(null)} />
      <GradeSheet />
    </Page>
  );
}
