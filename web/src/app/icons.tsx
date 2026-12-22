import { CalendarDays, CalendarX2, ClipboardCheck, Ellipsis, House, Mail, Megaphone, ChartNoAxesColumn, UserRound } from "lucide-react";

const p = { "aria-hidden": true, size: 20, strokeWidth: 1.9 } as const;
export const icons = {
  today: <House {...p} />,
  diary: <CalendarDays {...p} />,
  grades: <ChartNoAxesColumn {...p} />,
  tests: <ClipboardCheck {...p} />,
  mail: <Mail {...p} />,
  attendance: <CalendarX2 {...p} />,
  profile: <UserRound {...p} />,
  news: <Megaphone {...p} />,
  more: <Ellipsis {...p} />,
};
