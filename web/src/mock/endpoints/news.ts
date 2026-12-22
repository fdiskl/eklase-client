// /news, /surveys, /video-meetings, /home-tasks/{id}. Shapes as far as docs/API.md knows them.
import type { Route } from "../router";
import { addDays, stampAt, today } from "../time";

export const routes: Route[] = [
  ["GET", /^\/news$/, () => [
    { id: 1, title: "Ziemassvētku koncerts", body: "<p>Koncerts notiks skolas zālē plkst. 18:00. Aicināti visi!</p>", type: "School", isImportant: true, lastModificationDate: stampAt(addDays(today(), -1), 9, 30), attachments: [] },
    { id: 2, title: "Bibliotēkas darba laiks", body: "<p>Šonedēļ bibliotēka atvērta līdz plkst. 16:00.</p>", type: "School", isImportant: false, lastModificationDate: stampAt(addDays(today(), -4), 12, 0), attachments: null },
  ]],
  ["GET", /^\/surveys$/, () => [
    { id: 11, title: "Skolas ēdnīcas aptauja", authorName: "Skolas padome", timePublished: stampAt(addDays(today(), -3), 10), timeEnded: stampAt(addDays(today(), 9), 23), isNew: true, status: "ssid_Active", currentUserStatus: "srid_New", questionCount: 5 },
  ]],
  ["GET", /^\/video-meetings$/, () => [
    { id: 21, subject: { text: "<p>Konsultācija pirms pārbaudes darba</p>", attachments: [] }, timePeriod: { from: stampAt(addDays(today(), 1), 16), to: stampAt(addDays(today(), 1), 17) }, organizer: { firstName: "Demo", lastName: "Skolotāja" }, meetingStatus: "active", currentUserStatus: "vmid_Pending", url: "https://example.com/meet", isSingleSignOn: false },
  ]],
  ["GET", /^\/home-tasks\/\d+$/, () => ({ messageThread: { messages: [{ value: { text: "<p>Atbilde pievienota.</p>", attachments: [] }, authorName: "Demo Skolēns", timeCreated: stampAt(addDays(today(), -1), 18, 20) }] } })],
];
