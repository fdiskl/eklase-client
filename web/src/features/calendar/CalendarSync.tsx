import { useDbConsent } from "../../lib/privacy";
import { SyncLessons, SyncTests, useFeeds } from "./sync";

/** Mounted by Shell: sends what the user has syncing on for, once per page load and again when it changes. */
export function CalendarSync() {
  const { decided, calendars } = useDbConsent();
  if (!decided || !calendars) return null;
  return <ActiveCalendarSync />;
}

function ActiveCalendarSync() {
  const feeds = useFeeds().data;
  return (
    <>
      {feeds?.tests && <SyncTests token={feeds.tests} />}
      {feeds?.lessons && <SyncLessons token={feeds.lessons} />}
    </>
  );
}
