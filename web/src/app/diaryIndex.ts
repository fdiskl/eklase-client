// Homework and lesson topics of the school year so far (and the next weeks), for the search box. One /diary request,
// made when something is first typed.
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { isNoLesson, topicText } from "../features/diary/data";
import { lessonLink } from "../features/diary/link";
import type { DiaryDay } from "../features/diary/types";
import { ek } from "../lib/api";
import { addDays, isoDate, stripHtml } from "../lib/format";
import { useUser } from "../lib/queries";

export interface DiaryHit {
  key: string;
  kind: "homework" | "topic";
  subject: string;
  text: string;
  date: string;
  to: string;
}

const AHEAD = 28;

export function useDiaryIndex(on: boolean) {
  const year = useUser().data?.studyYear.datePeriod;
  const from = year?.from.slice(0, 10) ?? "";
  const soon = isoDate(addDays(new Date(), AHEAD));
  const to = year && year.to.slice(0, 10) < soon ? year.to.slice(0, 10) : soon;
  const q = useQuery({
    queryKey: ["diary-search", from, to],
    queryFn: async () => (await ek<DiaryDay[] | null>("/diary", { from, to })) ?? [],
    enabled: on && !!from,
    staleTime: 10 * 60_000,
  });
  const hits = useMemo(() => {
    const out: DiaryHit[] = [];
    for (const d of q.data ?? []) {
      const date = d.date.slice(0, 10);
      (d.lessons ?? []).forEach((l, i) => {
        if (isNoLesson(l.classJournalName)) return;
        const at = { subject: l.classJournalName, date, to: lessonLink(date, l.lessonNumber, l.classJournalName) };
        const topic = topicText(l);
        if (topic) out.push({ ...at, key: `topic:${date}:${i}`, kind: "topic", text: topic });
        for (const h of l.homeTasks ?? []) {
          const text = [stripHtml(h.task?.text), ...(h.task?.attachments ?? []).map((a) => a.name)].filter(Boolean).join(" ");
          if (text) out.push({ ...at, key: `hw:${h.id}`, kind: "homework", text });
        }
      });
    }
    return out.reverse(); // newest first
  }, [q.data]);
  return { hits, pending: on && q.isPending };
}
