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
import { focusOf } from "./focus";
import { Hero } from "./Hero";
import { Homework, useDoneAtOpen } from "./Homework";
import { Grades, Mail, NextDay, Notices, Tests, Week } from "./modules";
import { upcomingTests } from "./upcoming";

const TEST_HORIZON_DAYS = 14;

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

  const focus = focusOf(todayDay && isSchoolDay(todayDay) ? todayDay : undefined, nextSchool, bells, now);
  const fromToday = focus.kind === "now" || focus.kind === "next";
  // What's still ahead: from today while school's on, otherwise from tomorrow.
  const from = startOfDay(fromToday ? now : addDays(now, 1));
  const homework = [...due.values()].flat().filter((x) => parseDate(`${x.date}T00:00:00`) >= from);
  const tests = upcomingTests(days, schedule ?? [], due, from, addDays(startOfDay(now), TEST_HORIZON_DAYS + 1));
  // Once this week's lessons are over, the week that matters is the next one.
  const showNextWeek = focus.kind === "later" && parseDate(focus.day.date) >= addDays(monday, 7);
  const weekDays = (showNextWeek ? nextWeek.data : thisWeek.data) ?? [];
  const plan = { schedule, due, onOpen: setOpen, now };

  return (
    <Page wide title={fullDate(now)}>
      <div className="max-w-[1400px]">
        {thisWeek.isError ? <ErrorState error={thisWeek.error} retry={() => thisWeek.refetch()} /> : !ready ? <Loading lines={5} /> : <Hero focus={focus} {...plan} />}

        {/* Most urgent first. Columns flow top to bottom, so a module with nothing to say leaves no hole. */}
        <div className="mt-10 gap-x-14 [columns:3_20rem]">
          {ready && (
            <>
              {homework.length > 0 && <Homework items={homework} wasDone={wasDone} onOpen={setOpen} now={now} />}
              <Notices days={[...(lastWeek ?? []), ...days]} from={from} {...plan} />
              <Tests tests={tests} onOpen={setOpen} now={now} />
              {fromToday && nextSchool && <NextDay day={nextSchool} {...plan} />}
            </>
          )}
          <Mail now={now} />
          <Grades now={now} />
          {ready && <Week days={weekDays} next={showNextWeek} schedule={schedule} due={due} now={now} />}
        </div>
      </div>
      <LessonSheet open={open} onClose={() => setOpen(null)} />
      <GradeSheet />
    </Page>
  );
}
