# E-klase Family API (unofficial)

Reverse-engineered documentation of the private JSON API behind the E-klase family web app
(`https://family.e-klase.lv`, the "Skolēns / Vecāks" app). It was put together from the
production frontend bundle (`/assets/index-*.js`) and from live **GET-only** calls made with a
student account on 2026-12-01 and a parent account on 2026-12-22 (study year 2026./2027.).
What only comes from the bundle, and was never seen or tried live, is marked as such.

> **Privacy note.** `explore/samples/` holds raw API responses with the student's personal data:
> names, grades, absences, mail, phone and e-mail. Do **not** commit or publish it.
> `explore/.gitignore` already excludes it. The examples below are trimmed, and names
> in them are replaced with placeholders.

* Explorer script: `explore/explore.py`. It logs in, calls every read endpoint and saves the raw
  responses plus `samples/_status.json`.
* Parent accounts: `explore/explore_parent.py`, the same for every child, into `samples/parent/`. A guard in it refuses
  anything but GET after the login.
* Login implementation: `eklase.py` (`login()`, `api()`).

---

## Contents

1. [Overview](#1-overview)
2. [Endpoint summary](#2-endpoint-summary)
3. [User and profile](#3-user--profile)
4. [Diary, timetable and lessons](#4-diary-timetable--lessons)
5. [Grades](#5-grades)
6. [Homework and tests](#6-homework--tests)
7. [Attendance](#7-attendance)
8. [Mail and teacher messages](#8-mail--teacher-messages)
9. [News, galleries and notices](#9-news-galleries--notices)
10. [Surveys and video meetings](#10-surveys--video-meetings)
11. [Settings, links and payments](#11-settings-links--payments)
12. [Preschool and special plans](#12-preschool--special-plans)
13. [Write endpoints (not tested)](#13-write-endpoints-not-tested)
14. [Enumerations](#14-enumerations)
15. [Frontend routes that are not API paths](#15-frontend-routes-that-are-not-api-paths)

---

## 1. Overview

### Base URL

```
https://my.e-klase.lv/family/api
```

`https://my.e-klase.lv` (no `/family/api`) is also the base for relative SSO URLs returned by
`/links` and `/video-meetings` (`isSingleSignOn: true`).

### Authentication

The API uses OIDC Authorization Code with PKCE against `https://auth.e-klase.lv`, with
`client_id=web`, `redirect_uri=https://family.e-klase.lv/` and `scope=openid offline_access`.
See `eklase.py` for a working headless implementation:

1. `GET  auth.e-klase.lv/connect/authorize?...` sets the auth cookies.
2. `GET  auth.e-klase.lv/connect/login/token` returns `{"token": "<csrf>"}`.
3. `POST auth.e-klase.lv/connect/login` with JSON `{username, password}` and header `X-CSRF-TOKEN`.
4. `GET  authorize` again and follow the redirects until `https://family.e-klase.lv/?code=...`.
5. `POST auth.e-klase.lv/connect/token` with `grant_type=authorization_code`, `code` and `code_verifier`.

The token response contains `access_token`, `id_token`, `refresh_token`, `token_type=Bearer`,
`expires_in=3600` and `scope`. The access token lives for **1 hour**. The `refresh_token` should
work with the standard `grant_type=refresh_token` request to `/connect/token`. That request was
not tested.

There is also an unauthenticated discovery helper:

| | |
|---|---|
| `GET /auth-config` | `{"oidcDiscoveryUrl": "https://auth.e-klase.lv/connect/.well-known/openid-configuration"}` (200, no auth) |

### Request headers

| Header | Value | Notes |
|---|---|---|
| `Authorization` | `Bearer <access_token>` | Required on every call except `/auth-config`. |
| `x-profile-id` | `identity.profileId` from `/user/profiles/by-year` | Selects the profile (for a parent: the child and school). The web app sends it on almost every request. |
| `x-class-id` | `identity.classId` from `/user/profiles/by-year` | Selects the class (and therefore the study year). Always sent together with `x-profile-id`. |
| `Content-Type` | `application/json` | The axios default. |

**Profile and study-year selection.** The two headers alone decide whose data a read returns; observed with
a parent's children on every endpoint `explore/explore_parent.py` calls, with no `POST /user/profiles/switch` before it. If you send the identity
of a **previous study year** (for example `x-class-id` of last year's class), then `/user`, `/study-year-periods`,
`/evaluations/summary` and the other endpoints answer for that year. In that case `/user` returns
`class.isCurrent=false`, `isArchived=true` and that year's `studyYearId`. Use this to browse history.

**Without the headers** the server falls back to a profile of its own choice:

* Student: the current profile, so `/diary` worked identically with and without them.
* Parent: **not necessarily a current child**. The account tested got the profile the login itself belongs to, which was
  archived years ago (a former school of one child): `isArchived: true`, `activeStudyYears: []`, empty diary days for the
  current week, an empty application list and that profile's old mail. Reads with other headers in between did not
  change it. So a client must pick a child from `/user/profiles/by-year` (which works without headers) and
  send its identity on every request.

How the official app switches is in [section 3](#switching-profiles-in-the-official-app).

The web app sends requests with a 15 s timeout (120 s for uploads).

### Errors

| Status | Body | When |
|---|---|---|
| 400 | `{"type":"ValidationError","message":"Atrastas validācijas kļūdas.","validationErrors":[{"property","value","code","message"}]}` | Bad or missing query parameters (e.g. `/journal-reports` without journal id). |
| 400 | `{"type":"DomainError","code":"NonAttendanceRequestStudyYearEnded","message":"Kavējuma pieteikumu nevar iesniegt par mācību gadu, kas jau ir beidzies."}` | A business rule refused it; the reason is in `code`, and `message` can be shown to the user. |
| 401 | `{"type":"SecurityError","id":"<guid>","message":"An unexpected error occurred."}` | Missing or expired token. The web app refreshes the token and retries once. |
| 403 | `{"type":"SecurityError","id":"<guid>","message":"An unexpected error occurred."}` | Feature not available for this profile (student vs parent, school setting, hidden recipients). The frontend also reads these values of **`code`** (not `type`): `FamilyMemberHasNoProfiles`, `AccessTokenRevoked`, `ProfileNotAvailable` and `PremiumSubscriptionRequired`. On the first two it logs the user out. |
| 404 | `{"message":"No HTTP resource was found that matches the request URI '...'."}` | Unknown path (ASP.NET Web API). |
| 405 | `{"message":"The requested resource does not support http method 'GET'."}` | The path exists but does not accept GET (e.g. `/family-members`). |
| 500 | `{"type":"SystemError","id":"<guid>","message":"An unexpected error occurred."}` | E.g. `/diary` without `from`/`to`. |

Error `message` strings are in Latvian.

### Formats

* **Dates in query strings:** `YYYY-MM-DD` (frontend helper `xD`). Request bodies with times use
  local `YYYY-MM-DDTHH:mm:ss.SSS` without a time zone (helper `SD`).
* **Dates in responses:** local Latvian time **without** an offset, e.g. `"2026-11-30T00:00:00"`
  and `"2026-11-26T16:43:27.143"`. Some fields include one, e.g. `"2026-11-17T08:24:07.5210354+02:00"`.
  Period ends look like `"...T23:59:59.997"`.
* **Numbers as strings:** many grade and average fields are strings with a **decimal comma**
  (`"8,22"`, `"80,61%"`, `"10,00%"`). Newer chart endpoints give `{value: 8.22, stringValue: "8,22"}`.
  The frontend parses with `parseFloat(s.replace(",", "."))`.
* **Rich text:** lesson topics, homework, test descriptions, mail bodies and news are **HTML strings**.
  They are usually wrapped as `{text: "<p>..</p>", attachments: [...]}`.
* **Attachments:** `{id: "<guid>", sizeInBytes: 13986, name: "file.docx"}`. Download them with
  `GET /attachments/{id}`.
* **Empty collections** may come back as `null`, not `[]`. The frontend always coalesces with `?? []`.
  `/dashboard-advertisement-messages` returns literal `null`.
* **IDs:** integers, except attachment ids (GUID strings), `userPublicId`/`profileId` (numeric
  strings) and enum-like codes (`ltid_Test`, `ptid_Semester`, `standardType_fmft_inbox`, ...).

### Pagination

There is no generic pagination. Mail is the only list paged in the client:
`/mail/message-ids` returns **all** ids of a folder. The app splits them into chunks of 20 and
fetches each chunk with `/mail/messages?commaSeparatedIds=...`. Everything else takes a date
range or returns the whole (current-year) list.

### Premium features

`/user.premiumSubscription.isActive` says whether the family has E-klase's paid "Ģimenes komplekts".
It is the same for every child of a parent account (observed active for both, with one `endDate`), so it belongs to the
family, not to a child. Tested on 2026-12-17 with a free student account (`isActive: false`). These endpoints answer **403**
with `{"type":"SecurityError","code":"PremiumSubscriptionRequired","message":"Šī funkcija ir pieejama tikai ar Ģimenes komplektu."}`
(note: the reason is in `code`, not `type`):

* `/evaluations/summary`, `/journal-reports`, `/evaluation-ratings`
* `/classes/same-level`, `/lesson-types/current-student`, `/teacher-messages`

`/test-schedules` answers 200 with `[]`, and diary lessons carry no `scheduledTests`.

Everything else in the summary table behaves as for a paid account, including `/diary` over a whole
term in one request (every grade, with its lesson, is in it), `/evaluations/{id}` with the class
`statistics` (every classmate's result for that piece of work), `/test-reports/{testId}` with the
class's results per test and per question, `/journals`, `/evaluation-reports` (PDF), attendance and
mail. Per-grade statistics with a single value mean only this student has been marked so far. The web app builds the
grades pages from the diary for free accounts (`web/src/features/grades/data.ts`).

---

## 2. Endpoint summary

Status legend:

| Status | Meaning |
|---|---|
| **works** | 200 observed |
| **works (empty)** | 200, but no data for this account |
| **403/405/...** | Observed error |
| **not tested** | GET endpoint whose ids were not available (no data) |
| **write** | From the bundle only, never called |

Counts: **52 read endpoints** (42 work, 2 return 403, 8 could not be exercised for lack of data),
plus **41 write endpoints** (not tested).

| Area | Method | Path | Status |
|---|---|---|---|
| Auth | GET | `/auth-config` | works (no auth) |
| User | GET | `/user` | works |
| User | GET | `/user/profiles/by-year` | works |
| User | GET | `/student-join-offers` | works (empty) |
| User | GET | `/family-members/current-student/settings` | works |
| User | GET | `/family-members` | 405 (POST only) |
| Settings | GET | `/user-settings/notifications/{userPublicId}` | works |
| Settings | GET | `/user-settings/notifications` | 405 (PUT only) |
| Diary | GET | `/diary?from&to` | works (500 without params) |
| Diary | GET | `/study-year-periods` | works |
| Diary | GET | `/lesson-times` | works |
| Diary | GET | `/lesson-types/current-student?datePeriodModel.from&.to` | works |
| Diary | GET | `/classes/same-level` | works |
| Grades | GET | `/evaluations/summary` | works |
| Grades | GET | `/evaluations/{id}` | works |
| Grades | GET | `/evaluation-ratings?...` | works |
| Grades | GET | `/evaluation-reports?from&to` | works (PDF) |
| Grades | GET | `/evaluation-reports/final-evaluations?parameters=` | not tested |
| Grades | GET | `/journals` | works |
| Grades | GET | `/journal-reports?from&to&classId&disciplineId&groupIndex&joinedGroupId` | works |
| Homework | GET | `/home-tasks` | works |
| Homework | GET | `/home-tasks/{id}` | works |
| Tests | GET | `/test-schedules` | works |
| Tests | GET | `/test-reports/{testId}` | works |
| Homework | GET | `/third-party-events` | works (empty) |
| Attendance | GET | `/non-attendances/statistics?datePeriodModel.from&.to` | works |
| Attendance | GET | `/absence-excuses?datePeriodModel.from&.to` | works |
| Attendance | GET | `/non-attendance-applications` | works (parent), 403 (student) |
| Attendance | GET | `/non-attendance-applications/properties` | works (parent), 403 (student), 400 (past year) |
| Attendance | GET | `/non-attendance-applications/{id}` | works (parent) |
| Mail | GET | `/teacher-messages` | works |
| Mail | GET | `/mail/folders` | works |
| Mail | GET | `/mail/message-ids?request.folderType=...` | works |
| Mail | GET | `/mail/messages?commaSeparatedIds=...` | works |
| Mail | GET | `/mail/messages/{id}` | works |
| Mail | GET | `/mail/messages/{id}/recipients` | 403 (when recipients hidden) |
| Mail | GET | `/mail/recipient-groups?studyYearId` | works |
| Mail | GET | `/mail/recipient-groups/{id}/members?studyYearId` | works |
| Files | GET | `/attachments/{guid}` | works (binary) |
| News | GET | `/news` | works |
| News | GET | `/galleries/{id}` | not tested |
| News | GET | `/gallery-images/{id}` | not tested |
| News | GET | `/gallery-images/{id}/thumbnail?size=` | not tested |
| News | GET | `/dashboard-advertisement-messages` | works (`null`) |
| Surveys | GET | `/surveys` | works (empty) |
| Surveys | GET | `/surveys/{id}` | not tested |
| Surveys | GET | `/surveys/{id}/results` | not tested |
| Surveys | GET | `/survey-questions/{id}` | not tested |
| Video | GET | `/video-meetings` | works (empty) |
| Video | GET | `/video-meetings/{id}` | not tested |
| Misc | GET | `/links` | works |
| Payments | GET | `/payment-options` | works |
| Preschool | GET | `/preschool-education-plans` | works (empty) |
| Preschool | GET | `/preschool-special-needs-evaluations` | 403 (student and parent) |

The write endpoints are listed in [section 13](#13-write-endpoints-not-tested).

**Most useful for a student dashboard:**

| Endpoint | Gives you |
|---|---|
| `/diary` | Week view: lessons, topics, homework, grades, tests and notes. |
| `/evaluations/summary` | Recent grades. |
| `/test-schedules` | Upcoming tests. |
| `/journals` + `/journal-reports` | Full per-subject grade history and averages. |
| `/evaluation-ratings` | Averages and class comparison. |
| `/non-attendances/statistics` | Absences. |
| `/mail/message-ids` + `/mail/messages` | Mail. |
| `/study-year-periods` | Terms. |
| `/user` | Who, which class and which year. |

---

## 3. User and profile

### GET `/user`

Status **200**. Returns the logged-in person, school, class, study year, settings and
subscription. Responds for the profile selected by `x-profile-id`/`x-class-id`.

| Field | Type | Meaning |
|---|---|---|
| `firstName`, `lastName` | string | The **student's** name, for a parent too (the selected child) |
| `personType` | `Student` \| `Mother` \| `Father` \| `OtherResponsiblePerson` | Role |
| `personTypeName`, `personTypeId` | string, int | Localised role (`skolēns`, `tētis`), numeric id (3 = student, 4 = father) |
| `school` | `{id, tenantId, name, regionId}` | School (note the trailing spaces in `name`) |
| `class` | `{id, name, level, isCurrent}` | Class, e.g. `11.a`, level 11 |
| `studyYearId` | int | Current (selected) study year id. It is used as `studyYearId` in the mail endpoints. |
| `studyYear` | `{id, name, isCurrent, isNext, datePeriod{from,to}}` | Selected study year |
| `activeStudyYears[]` | same as `studyYear` | Years the account can access |
| `userPublicId` | string | Public user id. It is used in `/user-settings/notifications/{id}` and equals the selected `profileId`. |
| `username`, `emailAddress`, `phoneNumber` | string? | Contact data. For a parent's children `username` and `emailAddress` are **absent**; only the profile returned without headers had them. |
| `isArchived` | bool | `true` when viewing a past year's profile |
| `userSettings` | object | `isTestSchedulerEnabled`, `isAdvertisingEnabled`, `isSmsSubscriber`, `isCommercialNewsSubscriber`, `isRecurringPaymentsEnabled`, `isRecurringPaymentsEnabledForFamily`, `hasAgreedToTerms` |
| `premiumSubscription` | object | `isActive`, `endDate`, `hasDiscount`, `isActiveTillEndOfYear` |

```json
{
  "firstName": "Jānis", "lastName": "Bērziņš", "personType": "Student", "personTypeName": "skolēns", "personTypeId": 3,
  "school": {"id": 1000, "tenantId": "IDACC-ORG-…", "name": "… vidusskola ", "regionId": 2},
  "class": {"id": 123456, "name": "11.a", "level": 11, "isCurrent": true},
  "studyYearId": 23112,
  "studyYear": {"id": 23112, "name": "2026./2027.", "isCurrent": true, "isNext": false,
                "datePeriod": {"from": "2026-09-01T00:00:00", "to": "2027-08-31T23:59:59.997"}},
  "userPublicId": "4400000", "username": "…", "isArchived": false,
  "userSettings": {"isTestSchedulerEnabled": true, "hasAgreedToTerms": true, "…": "…"},
  "premiumSubscription": {"isActive": true, "endDate": "2027-07-30T00:00:00", "hasDiscount": true, "isActiveTillEndOfYear": true}
}
```

### GET `/user/profiles/by-year`

Status **200**. Returns every profile the account can view, grouped by study year (newest first).
The `identity` objects are what you send as `x-profile-id` / `x-class-id`. Before calling this
endpoint the first time, the web app calls `POST /user/profiles/sync` (a write, not needed for reads).

| Field | Type | Meaning |
|---|---|---|
| `studyYears[]` | array | One entry per year |
| `studyYears[].name` | string | `2026./2027.` |
| `studyYears[].isCurrent`, `isNext` | bool | |
| `studyYears[].notificationCount` | int | Unseen events in that year |
| `studyYears[].profiles[]` | array | Profiles (a parent sees one per child) |
| `…profiles[].identity` | `{profileId: string, classId: int}` | Profile selector |
| `…profiles[].user` | object | `firstName`, `lastName`, `schoolName`, `className`, `personType`, `personTypeName`, `studentDescription` |
| `…profiles[].notifications` | object | `count`, and in the parent's current year `summary`: `{evaluationCount, nonAttendanceCount, teacherMessagesCount{total,diaryAnnouncements,behaviorEntries}, mailMessageCount, surveyCount, videoMeetingCount, newsCount{school,commercial,systemInformation,total}}`. The student and past years had only `count`. |
| `studyYears[].inactiveProfiles[]` | array? | Profiles no longer active. Only the current year has the key. |
| `notificationCount` | int | Sum over the years |
| `defaultProfile` | identity? | The profile used without headers. Present for the student, **absent for the parent**. |

```json
{"studyYears": [
  {"name": "2026./2027.", "isCurrent": true, "isNext": false, "notificationCount": 0,
   "profiles": [{"identity": {"profileId": "4400000", "classId": 123456},
                 "user": {"firstName": "Jānis", "lastName": "Bērziņš", "schoolName": "…", "className": "11.a",
                          "personType": "Student", "personTypeName": "skolēns", "studentDescription": "11.a, …"},
                 "notifications": {"count": 0}}],
   "inactiveProfiles": []},
  {"name": "2025./2026.", "isCurrent": false, "profiles": [{"identity": {"profileId": "4400000", "classId": 336689}, "…": "…"}]}
]}
```

Profile ids can change between schools: the 2024 and earlier years have a different `profileId`.

### Parent accounts

Observed with one parent account with children at different schools and several study years. A child who changed school
has one profile id per school; one who didn't keeps the same id throughout.

* **A parent's `profileId` is the parent's own id for that child**, one per child and school. It is not the child's:
  the same child's own login has another `profileId` (and `userPublicId`) but the same `classId`. In
  `/family-members/current-student/settings` it is the parent's `userPublicId`.
* The names in `/user` and in `profiles[].user` are the **child's**; `personType` and `personTypeName` (`Father`,
  `tētis`) are the parent's. The parent's own name is nowhere in the API.
* Letters name a parent by the child as well: `<child's last name> <first name> (tēvs), <class>`.
* `studentDescription` is `<class>, <school>`.
* Unseen counters are per profile: the parent's "new" marks are independent of the child's.
* `userSettings`, `premiumSubscription`, `/payment-options` and `/student-join-offers` were identical for both children.
  Study year ids differ between schools for the same year.

Which features depend on the role (from the bundle; "parent" is `Mother`, `Father` or `OtherResponsiblePerson`):

| Parent only | Student only |
|---|---|
| Absence applications (buttons, list, "Aktīvie pieteikumi"; the app doesn't even request them for a student) | Sending an answer to a home task (parents see the thread read-only) |
| Adding a child by personal code (`POST /family-members`) | The "join" button on video meetings |
| Approving preschool evaluations (approval is per parent) | |

In a **past year or an inactive profile** the app blocks actions such as applying for or cancelling an absence.

### Switching profiles in the official app

From the bundle; only the reads were tried.

1. At start, `POST /user/profiles/sync` (a failure is ignored), then `GET /user/profiles/by-year`. The list is fetched
   again whenever the tab becomes visible, without the sync.
2. The chosen identity is kept in `sessionStorage`. With none stored and exactly one profile in the current year it is
   chosen automatically; with several the user gets a selection page (`/profile-selection`).
3. On a choice: `POST /user/profiles/switch` with the new identity as body, still with the **old** profile headers. If it
   fails, the app stays on the old profile and says `Neizdevās nomainīt profilu`.
4. Then the new identity is stored (so later requests carry the new headers), every cached answer except `/user` and the
   profile list is dropped, the app goes to `/home` and fetches `/user`.
5. A 403 with `code: ProfileNotAvailable` shows `Izvēlētais profils vairs nav pieejams`, repeats sync and the list
   **without** profile headers, and forgets the identity if it is no longer listed. Any other 403 (except the codes that
   log out) shows `Radās kļūda. Šī funkcija nav pieejama.`

No read depended on step 3. What the switch changes on the server is unknown.

### GET `/student-join-offers`

Status **200** (empty `[]`). Lists offers for a parent to link to a student. The frontend loads
it only after terms are accepted. Related writes: `/student-join-offers/remind-later` and `/decline`.

### GET `/family-members/current-student/settings`

Status **200**. Returns the family members linked to the current student and their contacts. The
web app shows them in Settings → Family. The same people for the student and the parent. The roles are
named `skolēns`, `tēvs`, `māte` here, unlike `tētis` in `/user`. There are no names.

| Field | Type | Meaning |
|---|---|---|
| `familyMembers[].personType` | enum | `Student`, `Mother`, `Father`, `OtherResponsiblePerson` |
| `familyMembers[].personTypeName` | string | Localised role |
| `familyMembers[].userProfile` | `{phoneNumber, emailAddress, userPublicId}` | May be `null`; `phoneNumber` (with `+371`) and `emailAddress` may be absent |

### GET `/family-members`

Status **405**. This path is POST only (add a family member by personal code; see section 13).

---

## 4. Diary, timetable and lessons

### GET `/diary`

Status **200**. **Required:** `from`, `to` (`YYYY-MM-DD`). The app always asks for one week
(Mon–Sun), sometimes with adjacent weeks prefetched. Without params it returns **500**.

The response is an array with one entry per day in the range.

| Field | Type | Meaning |
|---|---|---|
| `date` | datetime | Day |
| `isEmptyDay` | bool | No lessons (weekend or holiday) |
| `lessons[]` | array | Lessons of the day (see below) |
| `diaryNotes[]` | array | Class teacher notes `{teacherName, text, timeCreated}` |
| `behaviourEntries[]` | array | `{authorName, disciplineName, recordText, type: "positive"\|"negative", timeCreated}` |
| `videoMeetings[]` | array | Day-level meetings |

Each entry in `lessons[]`:

| Field | Type | Meaning |
|---|---|---|
| `lessonNumber` | int | Period number (1-based). Absent for lessons outside the timetable (clubs, extra lessons), which also lack `roomNumber` and `lastModification`. |
| `classJournalName` | string | Subject / journal name, e.g. `Latviešu valoda I` |
| `roomNumber` | string | Room |
| `isOnlyForCurrentWeek` | bool | One-off change (substitution) for this week |
| `lastModification` | `{authorName, timeModified}` | Last edit of the timetable slot |
| `lessonSubjects[]` | array | Lesson topic(s): `{value:{text(HTML),attachments[]}, isDraft, isTest, creation{authorName,timeModified}, lastModification?}`. `isTest` marks a test lesson. |
| `homeTasks[]` | array | Homework **given in** this lesson: `{id, task{text,attachments[]}, lessonDate, lessonNumberInDiary, journalName, authorName, timeCreated, lastModification, areAnswersEnabled, hasStudentAnswer}` |
| `evaluations[]` | array | Grades for this lesson (see below) |
| `scheduledTests[]` | array | `{description{text,attachments}}` |
| `thirdPartyEvents[]` | array | `{applicationId, applicationName, name, url, status, isDeleted, timePeriod{from,to}, date, lastModification}` (e.g. Uzdevumi.lv assignments). `url` is relative to `https://my.e-klase.lv` (`/Auth/OAuth/RemoteApp?client_id=…&destination_uri=…`, an SSO hop into the other system). |
| `videoMeetings[]` | array | |

Each entry in `evaluations[]` (the same shape as in `/evaluations/summary`):

| Field | Type | Meaning |
|---|---|---|
| `id` | int | Evaluation id. Use it with `/evaluations/{id}`. |
| `value` | string | The grade: `"8"`, `"50%"`, `"AP"`, `"n"` (absence) … |
| `valueFullName` | string? | Long form for codes, e.g. `"Apguvis"` for `AP` |
| `timeCreated` | datetime | When it was entered |
| `isNonAttendance` | bool | `true` if this is an absence mark, not a grade |
| `nonAttendanceReason` | string? | Absence type code |
| `isWeighted` | bool | Counts toward the weighted average |
| `editedEvaluation` | `{value}`? | Previous value if the grade was changed |
| `lesson` | object | `{date, type{name, abbreviation, lessonTypeId}, isTest, subject(HTML)}` |
| `isNew` | bool | Not yet seen |
| `hasComments` | bool | |

```json
[{"date": "2026-11-30T00:00:00", "isEmptyDay": false, "diaryNotes": [], "behaviourEntries": [], "videoMeetings": [],
  "lessons": [{
    "lessonNumber": 5, "classJournalName": "Latviešu valoda I", "roomNumber": "407", "isOnlyForCurrentWeek": false,
    "lastModification": {"authorName": "…", "timeModified": "2026-08-27T21:17:59.367"},
    "lessonSubjects": [{"value": {"text": "<p>Zinātniskās valodas stils.</p>", "attachments": []},
                        "isDraft": false, "isTest": false, "creation": {"authorName": "…", "timeModified": "2026-11-30T13:57:32.803"}}],
    "homeTasks": [{"id": 121811053, "task": {"text": "<p>Pielikumā DL- izpildīt 1., 2.uzdevumu.</p>",
                   "attachments": [{"id": "0fe95b61-…", "sizeInBytes": 13986, "name": "….docx"}]},
                   "lessonDate": "2026-11-30T00:00:00", "lessonNumberInDiary": 5, "journalName": "Latviešu valoda I",
                   "authorName": "…", "timeCreated": "2026-11-16T08:29:38.66", "areAnswersEnabled": false, "hasStudentAnswer": false}],
    "evaluations": [], "scheduledTests": [], "thirdPartyEvents": [], "videoMeetings": []}]}]
```

Homework appears on the lesson where it was **given**. Its `lessonDate` / `lessonNumberInDiary`
point to the lesson where it is **due**.

### GET `/study-year-periods`

Status **200**. Returns the terms of the selected study year.

| Field | Type | Meaning |
|---|---|---|
| `name` | string | `I semestris`, `Gads`, `Septembris` … |
| `datePeriod` | `{from, to}` | Range |
| `typeCode` | `ptid_Semester` \| `ptid_Year` \| `ptid_Month` | Period type |

The app ignores the months. It uses semesters and the year as filters for grades and absences.

```json
[{"name": "I semestris", "datePeriod": {"from": "2026-09-01T00:00:00", "to": "2026-12-31T23:59:59.997"}, "typeCode": "ptid_Semester"},
 {"name": "Gads", "datePeriod": {"from": "2026-09-01T00:00:00", "to": "2027-08-31T23:59:59.997"}, "typeCode": "ptid_Year"}]
```

### GET `/lesson-times`

Status **200** (`[]` for one of the two schools). Returns the bell schedule as an array of `{name, from, to}`, as typed by
the school: `{"name": "1.-2.st", "from": "8.45", "to": "10.05"}` (dots, two lessons in one row). Unused rows are `{}`.
The frontend drops entries where all three are empty and shows them in the "Timetable" sheet.

### GET `/lesson-types/current-student`

Status **200** (`[]` or e.g. `[{"id": 14, "name": "I semestra starpvērtējums"}]`). Params: `datePeriodModel.from`,
`datePeriodModel.to`. Lists the lesson types used in the period. It feeds the `lessonTypeId` filter of `/evaluation-ratings`.

### GET `/classes/same-level`

Status **200**. Lists parallel classes of the same grade level, e.g. `[{"id": 123456, "name": "11.a"}]`.
It is used for the `sameLevelClassIds` comparison in `/evaluation-ratings`.

---

## 5. Grades

### GET `/evaluations/summary`

Status **200**. Returns **recent** grades and absences, as shown on the home dashboard. For a
past year's profile it returned empty lists, so use `/journal-reports` for full history.

| Field | Type | Meaning |
|---|---|---|
| `evaluations[]` | array | Same shape as diary evaluations, plus `disciplineName` |
| `nonAttendances[]` | array | `{date, nonAttendances[]}` grouped by day (same item shape as `/non-attendances/statistics`) |

```json
{"evaluations": [{"id": 1542991769, "value": "8", "timeCreated": "2026-11-26T16:43:27.143", "disciplineName": "Vācu valoda",
   "isNonAttendance": false, "isWeighted": true, "isNew": false, "hasComments": false,
   "lesson": {"date": "2026-11-20T00:00:00", "type": {"name": "Pārbaudes darbs", "abbreviation": "p.d.", "lessonTypeId": "ltid_Test"},
              "isTest": true, "subject": "<p>…</p>"}}],
 "nonAttendances": []}
```

### GET `/evaluations/{id}`

Status **200**. Returns the detail of one grade: author, weight, lesson, edit history and class
statistics.

| Field | Type | Meaning |
|---|---|---|
| `evaluation` | object | `{id, value, authorName, timeCreated, evaluationWeight ("10,00%"), testNotes, achievementRecordText?}` |
| `lesson` | object | `{type, lessonDate, lessonSubject{text,attachments}, disciplineName, testId, lessonNumberInDiary, creation, lastModification}` |
| `lesson.testId` | int? | If set, `/test-reports/{testId}` has a per-question report |
| `editedEvaluations[]` | array | Previous values |
| `statistics` | object? | `chartItems[]` (all class grades, sorted descending), `studentPlace`, `indexOfStudentEvaluation`, `averageClassEvaluation` ("8,22") |

```json
{"evaluation": {"id": 1542991769, "value": "8", "authorName": "…", "timeCreated": "2026-11-26T16:43:27.143",
                "evaluationWeight": "10,00%", "testNotes": ""},
 "lesson": {"type": {"name": "Pārbaudes darbs", "abbreviation": "p.d.", "lessonTypeId": "ltid_Test"},
            "lessonDate": "2026-11-20T00:00:00", "lessonSubject": {"text": "<p>…</p>", "attachments": []},
            "disciplineName": "Vācu valoda", "testId": 22172514, "lessonNumberInDiary": 5},
 "editedEvaluations": [],
 "statistics": {"chartItems": [10.0, 10.0, 9.0, 9.0, 8.0, 8.0, 7.0, 7.0, 6.0], "studentPlace": 5,
                "indexOfStudentEvaluation": 4, "averageClassEvaluation": "8,22"}}
```

**Weights.** `evaluationWeight` is the grade's share of the subject's final grade. It is sent **only here**: lists
(diary, summary, journal reports) carry just `isWeighted` (`journalItems[].isWeightedEvaluation` in journal
reports). It is absent for unweighted grades. The "Weighted" average in `/evaluation-ratings` and
`journal-reports` `charts.weightedChartData` is Σ weight·grade / Σ weight over the weighted grades only
(checked: 9 at 10% and 6 at 15% give 7,2; 9, 9, 10 at 7%, 7%, 8% give 9,36). Unweighted grades and percentages
do not count in it. Weights within one subject differ (e.g. 7%, 8%, 10%, 15%, 25%, 30%).

`isNew` might be cleared server-side when this endpoint is called. That was not verified. The
web app clears unseen counters explicitly with `POST /user-unseen-events/reset`.

### GET `/evaluation-ratings`

Status **200**. This is the premium "Ratings" page: the student's averages compared with the class.

| Param | Example | Meaning |
|---|---|---|
| `datePeriodModel.from`, `datePeriodModel.to` | `2026-09-01`, `2026-12-31` | Period (use `/study-year-periods`) |
| `includeSameLevelClasses` | `false` | Include parallel classes in the comparison |
| `sameLevelClassIds` | `123456` (repeatable, no `[]` indexes) | Which parallel classes to include |
| `lessonTypeId` | optional | Filter by lesson type |

The response is an array with one entry per grading scale `type`: `Numeric`, `Percent` or `Weighted`.

| Field | Type | Meaning |
|---|---|---|
| `type` | enum | Grading scale |
| `charts.averageEvaluationsByDisciplineChart.chartValues[]` | array | Per subject: `{disciplineId, disciplineName, averageClassEvaluation{value,stringValue}, averageStudentEvaluation{…}, isStudentEvaluationHigherOrEqualToClassEvaluation}` |
| `charts.averageEvaluationsByDisciplineChart.averageClassEvaluationTotal` / `averageStudentEvaluationTotal` | `{value, stringValue}` | Overall averages |
| `charts.studentAverageEvaluationsCharts.chartsByDiscipline[]` | array | Per subject, `chartValues[]` holds every classmate's average as `{evaluation{value,stringValue}, isCurrentStudent}`. Use it to compute rank. |
| `charts.studentAverageEvaluationsCharts.summaryChartForAllDisciplines` | object | Same as above, across all subjects |
| `charts.evaluationStringValues` | object | |

```json
[{"type": "Numeric", "charts": {
   "averageEvaluationsByDisciplineChart": {
     "chartValues": [{"disciplineId": 72211, "disciplineName": "Programmēšana I",
                      "averageClassEvaluation": {"value": 7.79, "stringValue": "7,79"},
                      "averageStudentEvaluation": {"value": 9.0, "stringValue": "9"},
                      "isStudentEvaluationHigherOrEqualToClassEvaluation": true}],
     "averageClassEvaluationTotal": {"value": 8.58, "stringValue": "8,58"},
     "averageStudentEvaluationTotal": {"value": 8.53, "stringValue": "8,53"}},
   "studentAverageEvaluationsCharts": {"chartsByDiscipline": [{"disciplineId": 72211, "chartValues": [{"evaluation": {"value": 10.0, "stringValue": "10"}, "isCurrentStudent": false}]}],
                                       "summaryChartForAllDisciplines": {"…": "…"}}}}]
```

### GET `/evaluation-reports`

Status **200**, `application/pdf`. Params: `from`, `to` (`YYYY-MM-DD`). Returns a PDF grade report
for the period, the "Download report" button (≈94 kB).

### GET `/evaluation-reports/final-evaluations`

Not tested. Param: `parameters=<opaque>`. Returns a PDF of final (term or year) grades. The
`parameters` value comes from a link inside a mail message of the form
`.../Family/PupilMarksFinal?parameters=...`. The frontend intercepts such links.

### GET `/journals`

Status **200**. Lists the subject journals the student belongs to, sorted by name.

| Field | Type | Meaning |
|---|---|---|
| `journalId` | `{classId, disciplineId, groupIndex, joinedGroupId}` | Composite key. Spread it into `/journal-reports` params. |
| `name` | string | Subject name |
| `journalTeachers[]` | `{firstName, lastName}` | Teachers |

```json
[{"journalId": {"classId": 123456, "disciplineId": 72201, "groupIndex": 1, "joinedGroupId": 0},
  "name": "Bioloģija I", "journalTeachers": [{"lastName": "…", "firstName": "…"}]}]
```

### GET `/journal-reports`

Status **200**. This is the per-subject page: every lesson with topic and homework, grade charts
and absences.

The params are `from`, `to` plus all four `journalId` fields. Send them flat as `classId`,
`disciplineId`, `groupIndex` and `joinedGroupId`. `joinedGroupId=0` is accepted. Omitting the keys
returns 400 "must be greater than 0".

| Field | Type | Meaning |
|---|---|---|
| `teacherName` | string | |
| `journalItems[]` | array | One per lesson: `{date, lessonNumber, entryType ("realLesson"), lessonTypeGlobalIdentity, isTest, isDraft, isWeightedEvaluation, record}` |
| `journalItems[].record.lesson` / `.specialLesson` | object | `{subjectWithAttachments{text,attachments}, homeTasks[], lessonType, lessonTypeCode, evaluation?}`. `evaluation` has the same shape as a diary evaluation. |
| `journalItems[].record.behaviourEntry` | object? | `{subject, authorName, notes, dateCreated, type}` |
| `charts.decimalChartData` / `percentChartData` / `achievableResultChartData` | object? | `{chartItems[] (class averages), studentPlace, indexOfStudentEvaluation, averageClassEvaluation{value,stringValue}, studentEvaluation{…}}` |
| `allEvaluationsCharts[]` | array | `{type, chartItems[{value, lessonDate}]}`: the student's grades over time, per scale |
| `thirdPartyEvents[]` | array | |
| `nonAttendancesByType` | object | `{justified[], nonJustified[], total, attendableLessonsCount}` |

```json
{"teacherName": "…",
 "journalItems": [{"date": "2026-11-30T00:00:00", "lessonNumber": 8, "entryType": "realLesson",
   "lessonTypeGlobalIdentity": "ltid_Lesson", "isTest": false, "isDraft": false, "isWeightedEvaluation": false,
   "record": {"lesson": {"homeTasks": [], "subjectWithAttachments": {"text": "<p>ST - Vielu transports</p>", "attachments": []},
                         "lessonType": "Mācību stunda", "lessonTypeCode": "ltid_Lesson"}}}],
 "charts": {"decimalChartData": {"chartItems": [10.0, 10.0, 9.5], "studentPlace": 9, "indexOfStudentEvaluation": 8,
            "averageClassEvaluation": {"value": 8.44, "stringValue": "8.44"}, "studentEvaluation": {"value": 8.5, "stringValue": "8.5"}}},
 "allEvaluationsCharts": [{"type": "Numeric", "chartItems": [{"value": 9.0, "lessonDate": "2026-10-12T00:00:00"}]}],
 "thirdPartyEvents": [],
 "nonAttendancesByType": {"justified": [], "nonJustified": [], "total": 0, "attendableLessonsCount": 36}}
```

---

## 6. Homework and tests

### GET `/home-tasks`

Status **200** (`[]` for one school, five tasks for the other). This is the "Homework" list. Items are
`{id, task{text,attachments}, journalName, lessonDate, lessonNumberInDiary, authorName, timeCreated,
lastModification, areAnswersEnabled, hasStudentAnswer}`. The UI merges it with
`/third-party-events`. `lessonNumberInDiary` can be absent. It appeared to list only upcoming homework, and
for one school it was empty even though the diary contained homework. **Use `/diary` for homework.**

### GET `/home-tasks/{id}`

Status **200**. Returns the detail of one home task (the id comes from the diary).

| Field | Type | Meaning |
|---|---|---|
| `homeTask` | object | Same shape as the diary homework item |
| `messageThread` | object? | Absent when answers are off (the only case seen). If answers are enabled: `{messages[{value{text,attachments}, …}]}`. These are the student's and teacher's replies. Posting goes through `POST /home-tasks/{id}/messages`. |

### GET `/third-party-events`

Status **200** (`[]`). Lists assignments from external systems (Uzdevumi.lv, Soma):
`{applicationId, name, url, isDeleted, classJournalName{disciplineName}, lastModification}`.

### GET `/test-schedules`

Status **200**. Returns upcoming scheduled tests ("Pārbaudes darbu grafiks"), grouped by date.

| Field | Type | Meaning |
|---|---|---|
| `date` | datetime | Test day |
| `scheduledTests[].discipline` | `{name, teacherNames[]}` | Subject |
| `scheduledTests[].description` | `{text(HTML), attachments}` | Topic |
| `scheduledTests[].lessonNumberInDiary` | int | Period |
| `scheduledTests[].lastModification` | `{authorName, timeModified}` | |

```json
[{"date": "2026-12-08T00:00:00", "scheduledTests": [
   {"discipline": {"name": "Fizika I", "teacherNames": ["…"]},
    "lastModification": {"authorName": "…", "timeModified": "2026-11-17T08:24:07.5210354+02:00"},
    "description": {"text": "<p>PD \"Ideāla gāze un MKT\"</p>", "attachments": []},
    "lessonNumberInDiary": 3}]}]
```

### GET `/test-reports/{testId}`

Status **200**. Returns a per-question test analysis. The `testId` comes from
`/evaluations/{id}` → `lesson.testId`.

| Field | Type | Meaning |
|---|---|---|
| `disciplineName`, `date` | | |
| `evaluationType` | `Numeric` \| … | |
| `studentEvaluation` | string | The grade, e.g. `"8"` |
| `studentPointPercentage`, `averageClassPointPercentage` | string | `"81,91%"`, `"80,61%"` |
| `averageClassEvaluation` | string | `"8,22"` |
| `totals` | `{maxTestPoints, pointsOfStudent, averageClassPoints}` | Strings |
| `testSubject` | `{text, attachments}` | |
| `testQuestionReportItems[]` | array | `{orderNumber, questionText, maxPoints, pointsOfStudent, classAveragePoints, chartItems[{value, place, isCurrentUser}]}` |
| `chartItems[]` | array | Class distribution of total percentages `{value, place, isCurrentUser}` |
| `evaluationScaleItems[]` | array | Grading scale: `{evaluationValue, points, percent, isCurrentUserEvaluation}` |

```json
{"disciplineName": "Vācu valoda", "date": "2026-11-20T00:00:00", "evaluationType": "Numeric",
 "studentEvaluation": "8", "studentPointPercentage": "81,91%", "averageClassPointPercentage": "80,61%",
 "averageClassEvaluation": "8,22",
 "totals": {"averageClassPoints": "75,78", "maxTestPoints": "94", "pointsOfStudent": "77"},
 "testQuestionReportItems": [{"orderNumber": 1, "questionText": "Teksta vārdos ievieto trūkstošos burtus.",
   "maxPoints": "14", "classAveragePoints": "11,44", "pointsOfStudent": "13",
   "chartItems": [{"value": "100", "place": 1, "isCurrentUser": false}]}],
 "evaluationScaleItems": [{"evaluationValue": "10", "points": "89,3", "percent": "95%", "isCurrentUserEvaluation": false}]}
```

---

## 7. Attendance

### GET `/non-attendances/statistics`

Status **200**. Params: `datePeriodModel.from`, `datePeriodModel.to`. Returns absence lists and
counts per discipline type.

| Field | Type | Meaning |
|---|---|---|
| `justified[]`, `nonJustified[]` | array | Grouped by day: `{date, nonAttendances[{id, disciplineName, disciplineType, value, type}]}` |
| `…nonAttendances[].value` | string | Mark shown in the journal (`n`, `s`, …) |
| `…nonAttendances[].type` | `s` \| `c` | `s` = sickness, `c` = other reason |
| `disciplineTypes[]` | array | `{type (MandatoryContent / InterestEducation / OptionalLesson / ExtendedDay), attendableLessonsCount, total, justifiedCount, sicknessCount, otherCount, nonJustifiedCount}` |

```json
{"justified": [{"date": "2026-09-30T00:00:00", "nonAttendances": [
   {"id": 1525954389, "disciplineName": "Eksperimentālā ķīmija", "disciplineType": "MandatoryContent", "value": "n", "type": "c"}]}],
 "nonJustified": [],
 "disciplineTypes": [{"type": "MandatoryContent", "attendableLessonsCount": 422, "total": 2, "justifiedCount": 2,
                      "sicknessCount": 0, "otherCount": 2, "nonJustifiedCount": 0}]}
```

### GET `/absence-excuses`

Status **200**. Params: `datePeriodModel.from`, `datePeriodModel.to`. Lists the excuses
registered by the class teacher or parent.

| Field | Type | Meaning |
|---|---|---|
| `period` | `{from, to}` | Covered time |
| `type` | `Unjustified` \| `Sickness` \| `Other` | |
| `notes` | string | Free text. An excuse made from a parent's application reads `Vecāku komentārs: <reasonText>` |
| `timeCreated`, `authorUserId`, `authorName` | | Who registered it |

### GET `/non-attendance-applications`

"Pieteikt kavējumu": a parent announces an absence. Status **200** for a parent (observed for both children, at different
schools), **403** `{"type": "SecurityError", "id": "<guid>", "message": "An unexpected error occurred."}` for a student,
without a `code`. A 403 for a parent (say, a school that turned the feature off) was never seen.

Returns the applications of the selected child and study year, newest first; past years work too. An application by either
parent is in both parents' lists. `/non-attendance-applications/{id}` returns one item in exactly the same shape.

| Field | Type | Meaning |
|---|---|---|
| `id` | int | |
| `reasonText` | string | Plain text, may contain `\n` |
| `absencePeriod` | `{from, to}` | Whole days: `…T00:00:00` to `…T23:59:59.997`. All those seen were single days; none held lesson times. |
| `isExpired` | bool | The period is over. The app splits the list on it: `Aktuālie` / `Vecāki kavējumi` |
| `isCanceled` | bool | |
| `canceledPeriod`, `canceledBy` | as `absencePeriod`, `createdBy` | Only when cancelled |
| `createdBy` | `{authorName, timeModified}` | `authorName` is the role, `mamma`, not a name |
| `cateringRequest` | object? | **Absent** at schools without `isCateringEnabled` |
| `cateringRequest.isCateringCanceled` | bool | `true`: no school meals during the absence |
| `cateringRequest.statusType` | `New` \| `Confirmed` \| `Error` \| `Canceled` | Whether the caterer's system took it. Only `Confirmed` was seen |
| `cateringRequest.destinationSystemType` | `Riga` \| `Milly` \| `None` | Where it was sent. `None` when meals are still needed. `Milly` is from the bundle |
| `cateringRequest.cateringPeriod` | `{from, to}` | Same as the absence in every case seen |
| `cateringRequest.canceledPeriod` | `{from, to}`? | From the bundle: after a cancellation |

**The application itself has no status**: it is registered at once (`Kavējums reģistrēts izglītības iestādē`). `statusType` is
about school meals only.

```json
[{"id": 700000002, "isCanceled": false, "reasonText": "…", "isExpired": true,
  "absencePeriod": {"from": "2026-10-06T00:00:00", "to": "2026-10-06T23:59:59.997"},
  "createdBy": {"authorName": "mamma", "timeModified": "2026-10-05T18:20:31.1234567"},
  "cateringRequest": {"isCateringCanceled": true, "destinationSystemType": "Riga", "statusType": "Confirmed",
                      "cateringPeriod": {"from": "2026-10-06T00:00:00", "to": "2026-10-06T23:59:59.997"}}},
 {"id": 700000001, "isCanceled": true, "reasonText": "…", "isExpired": true,
  "absencePeriod": {"from": "2026-10-01T00:00:00", "to": "2026-10-01T23:59:59.997"},
  "canceledPeriod": {"from": "2026-10-01T00:00:00", "to": "2026-10-01T23:59:59.997"},
  "createdBy": {"authorName": "mamma", "timeModified": "2026-09-29T17:05:44.7654321"},
  "canceledBy": {"authorName": "mamma", "timeModified": "2026-09-30T20:10:09.123"}}]
```

An application later shows up in `/absence-excuses`, entered by the class teacher with the reason quoted.

### GET `/non-attendance-applications/properties`

Status **200** for a parent, **403** for a student. The form's configuration, per school. For a past year: **400**
`DomainError` / `NonAttendanceRequestStudyYearEnded`.

```json
{"validPeriod": {"from": "2026-12-22T00:00:00+02:00", "to": "2027-08-31T23:59:59.997"},
 "periodLimitInDays": 30, "isCateringEnabled": true, "isRigaCateringEnabled": true}
```

`validPeriod.from` was today, **with** an offset, unlike `to`. Both catering flags were `false` at the other school.
Applications made on the morning of the day itself exist in the lists.

### Applying for an absence

Read from the production bundle on 2026-12-22; **never called**.

**`POST /non-attendance-applications`**, JSON. Answers with the application (the app shows the result from it).

```json
{"datePeriod": {"from": "2026-12-28T00:00:00.000", "to": "2026-12-29T00:00:00.000"},
 "applicationText": "…", "isCateringCanceled": true}
```

- Whole days only: there are two dates, no times and no lessons. `to` is the **midnight that starts the last day**; the
  server evidently extends it to the end of that day. Format: local time, milliseconds, no offset.
- `from` starts as `validPeriod.from` (today); `to` starts empty.
- `from` can be any day of `validPeriod`; `to` from `from` to `from + periodLimitInDays - 1`, but not past
  `validPeriod.to`. So the limit counts both ends. Moving `from` pulls `to` into that range.
- The reason is required. The app sets no maximum length and does not trim it; the server's limit is unknown.
- With `isCateringEnabled` the user must answer the meals question, nothing is preselected, and `isCateringCanceled` is
  sent (`true` = no meals needed). Otherwise the key is left out.
- `isRigaCateringEnabled` only adds the note about the 07:00 limit. The app does not enforce it.
- Error `code: NonAttendanceRequestPeriodOverlaps`: the "already applied" dialog. Any other error: a generic dialog that
  can send the same body again. The status of the overlap error is not visible in the bundle (the ended-year error is 400).
- Sent again after a timeout, the request could create a second application; overlap should catch it.

**After sending** the app shows the result. While `cateringRequest.statusType` is `New` it repeats
`GET /non-attendance-applications/{id}` every 2 s, 15 answers at most, then shows the generic error dialog. The
detail view polls the same way. Without a `cateringRequest` there is nothing to wait for.

**`DELETE /non-attendance-applications/{id}`**, no body, cancels. Offered while `!isCanceled && !isExpired`, after a
confirmation. If meals were refused through Riga and today is within the period, the 07:00 disclaimer is added.

**`PUT /non-attendance-applications/{id}/catering`**, no body, sends a failed meal refusal **again**; it does not cancel meals.
Offered only on the result sheet when `isCateringCanceled`, `statusType` is `Error` and the destination is `Riga`.

| Where | Text |
|---|---|
| Button, form title | `Pieteikt kavējumu`, `Kavējuma pieteikšana` |
| Fields | `No`, `Līdz`, placeholder `Kavējuma iemesls`, submit `Pieteikt` |
| Meals | `Vai ir nepieciešama ēdināšana šajā laika periodā?` `Ir nepieciešama ēdināšana` / `Nav nepieciešama ēdināšana` |
| Riga note | `Šodienai iespējams atteikt ēdināšanu tikai līdz pulksten 07:00` |
| Missing | `Lūdzu, norādiet kavējuma beigu datumu`, `Lūdzu, ievadiet kavējuma iemeslu`, `Lūdzu, izvēlieties ēdināšanas variantu` |
| Overlap | `Norādītaja periodā jau ir reģistrēts kavējuma pieteikums!` (sic) `Norādiet citu periodu vai vispirms atsauciet esošo kavējuma pieteikumu.` |
| Other error | `Kaut kas nogāja greizi`, `Lūdzu, mēģiniet vēlreiz.`, `Mēģināt vēlreiz` |
| Result | `Kavējuma pieteikums`, `Kavējums reģistrēts izglītības iestādē`, `Ēdināšana ir nepieciešama`, `Ēdināšana nav nepieciešama`, `Nosūtīts RD`, `Nosūtīts Mily` |
| Meals failed | `Ēdināšanu neizdevās atcelt`, `Kļūda, neizdevās saņemt informāciju no sistēmas` |
| List | `Kavējumu pieteikumi`, `Aktuālie`, `Vecāki kavējumi`, `Atsaukts`, `Nav aktuālu kavējumu pieteikumu`, `Nav vēsturisku kavējuma pieteikumu` |
| Detail | `Kavējums pieteikts` / `Kavējums atsaukts`, `Pieteikts: {name}, {datetime}`, `Atsaukts: {name}, {datetime}`, `Atsaukt pieteikumu` |
| Cancelled | `Pieteikuma atsaukšana`, `Kavējums atsaukts izglītības iestādē`, `Ēdināšanas atteikums atsaukts.` |
| Cancel dialog | `Vai tiešām vēlaties atsaukt kavējuma pieteikumu?` `Informācija par izmaiņām tiks nodota izglītības iestādei un ēdinātājiem.` `Atsaukt` / `Atcelt` |
| Cancel, Riga today | `Ēdināšanas atteikumu šodienai var atsaukt līdz plkst. 07:00` |
| Past year | `Izvēlēts pagātnes mācību gads vai neaktīvs šī mācību gada profils. Šī funkcija nav pieejama.` |

---

## 8. Mail and teacher messages

**Mail belongs to a profile, not to the account.** A parent has a separate mailbox per child and school: the inboxes of the
two children (and of the old profile) had no message id in common, and the recipient groups differ too. The mailbox
follows `profileId` across years. The unread count of each is `notifications.summary.mailMessageCount`.

### GET `/teacher-messages`

Status **200**. Lists diary announcements and behaviour entries of the year for the dashboard, newest first. Only
behaviour entries were seen (dozens for one child, `[]` for another).

```json
[{"id": "SCHMGMT-BEHAVIOR-…", "date": "2026-12-01T00:00:00", "typeName": "Uzvedības ieraksts", "text": "…", "authorName": "…",
  "isNew": false, "behaviorEntry": {"disciplineName": "…", "type": "positive"}}]
```

### GET `/mail/folders`

Status **200**. Lists mail folders with the actions and search types each one allows.

| Field | Type | Meaning |
|---|---|---|
| `type` | enum | `standardType_fmft_inbox`, `_unread`, `_followUp`, `_deleted`, `_drafts`, `_sent` |
| `name` | string | `Ienākošās`, `Nelasītās`, `Svarīgās`, `Dzēstās`, `Melnraksti`, `Aizsūtītās` |
| `actions[]` | `{type, name}` | `type_mfa_delete`, `type_mfa_permanentDelete`, `type_mfa_markAsRead`, `type_mfa_markAllAsRead`, `type_mfa_refresh` |
| `searchTypes[]` | `{type, name}` | `standardType_mfst_author`, `standardType_mfst_subject` |

### GET `/mail/message-ids`

Status **200**. Returns all message ids in a folder, newest first, as a flat `int[]`. The inbox
of the test account held 140 ids.

| Param | Example |
|---|---|
| `request.folderType` | `standardType_fmft_inbox` (required) |
| `request.searchType` | `standardType_mfst_author` (optional) |
| `request.searchValue` | search text (optional) |

### GET `/mail/messages?commaSeparatedIds=1,2,3`

Status **200**. Returns the given messages in full, including the body. The app sends 20 ids per
request.

| Field | Type | Meaning |
|---|---|---|
| `id` | int | |
| `subject` | string | |
| `body` | string (HTML) | Full body. The list preview is derived from it client-side. |
| `timeCreated` | datetime | |
| `authorName`, `authorUserId` | string, int | `authorUserId == 0` means a system message |
| `recipientsData` | `{hideRecipients, loadRecipientsSeparately, recipients[]}` | When `loadRecipientsSeparately`, fetch `/mail/messages/{id}/recipients` (unless hidden) |
| `attachments[]` | attachment | Download with `/attachments/{id}` |
| `status` | `unread` \| `read` \| `replied` \| `forwarded` | |
| `followUpStatus` | `none` \| `marked` \| `compleated` (sic) | "Important" flag |
| `isNew` | bool | |
| `draft` | object? | Present for drafts |

```json
[{"id": 190456550, "subject": "Konspekti, ko var izmantot PD", "body": "<p>Labdien!<br>…</p>",
  "timeCreated": "2026-11-30T15:55:42.563", "authorName": "… (darbinieks)", "authorUserId": 4081538,
  "recipientsData": {"hideRecipients": true, "loadRecipientsSeparately": true, "recipients": []},
  "attachments": [], "status": "read", "followUpStatus": "none", "isNew": false}]
```

Bodies can contain links the frontend intercepts: `/Family/ReportPupilMarks/Get` (opens the
evaluation report), `/Family/PupilMarksFinal?parameters=` (final evaluations PDF),
`/Attachment/Get/<id>`, `app-link/individual-support-plans`, `/preschool-evaluation-submissions`,
and elements with class `open-mail-ht-answer` and `data-htid` (opens a home task).

### GET `/mail/messages/{id}`

Status **200**. Returns one message in the same shape as above. Only already-read messages were
fetched. The UI marks a message read with an explicit `PATCH /mail/messages/read`, so GET probably
does not change read state. That was not verified for unread messages.

### GET `/mail/messages/{id}/recipients`

Status **403** for a message with `hideRecipients: true`. Otherwise it returns the recipient list
`[{id, name, status, …}]`.

### GET `/mail/recipient-groups?studyYearId=`

Status **200**. Lists the groups the user may write to.

```json
[{"id": 132185, "name": "Klases skolotāji"}]
```

A parent also gets `Darbinieki`, `Ģimene`, `Klasesbiedru vecāki` and groups the school made itself.

### GET `/mail/recipient-groups/{groupId}/members?studyYearId=`

Status **200**. Lists the members of a group, e.g. teachers with their subjects. The frontend
removes duplicate ids.

```json
[{"id": 4722133, "lastName": "…", "firstName": "…", "description": "(Matemātika I/II)"}]
```

### Writing mail

Read from the production bundle on 2026-12-02 (`family.e-klase.lv/assets/index-*.js`); **never called** against the
real API. The flow is: create a draft, update it, send it. The official app autosaves 3 s after the last change; there
is no separate "delete draft" step after sending.

| Step | Call | Body |
|---|---|---|
| Create draft | POST `/mail/messages` | the draft body below. Response `{id, body}` |
| Update draft | PUT `/mail/messages/{id}` | the draft body below |
| Send | PUT `/mail/messages/{id}/send` | the same, but `recipients` is `[{id, name}]` |
| Attach a file | POST `/attachments` | multipart: `uploadOrigin` = `mail`, `files` = one file |

```json
{"subject": "RE: …", "body": "<p>…</p>", "previousMessageId": 0, "messageType": "mdt_new",
 "recipients": [{"id": 1, "groupId": 2, "name": "First Last", "description": "(Matemātika)"}],
 "attachments": [{"id": "<guid>", "name": "a.pdf", "sizeInBytes": 123}]}
```

- `previousMessageId` is 0 for a new message; `messageType` is `mdt_new`, `mdt_reply` or `mdt_forward`.
- `recipients`: `name` is `firstName lastName` from the group member, `groupId` the group it was picked from. A reply's
  recipient has no `groupId` and `description: ""`. Duplicate ids are dropped. A stored draft returns the list as a JSON
  string in `draft.recipients`.
- `body` is TipTap HTML; empty is `<p></p>`. The app limits it to 10 000 characters and requires recipients, subject and
  body before sending.
- Reply and forward: subject prefix `RE: ` / `FWD: `; a reply goes to the sender (in Sent: to the first recipient).
  There is no reply-all, and neither is offered in Deleted. The app creates the draft with an empty body as soon as the
  composer opens and shows the returned `body` as the quote. The quote is display only: later PUTs and the send carry
  just the user's text, so the server presumably appends the history (not verified). A forward doesn't list the
  original attachments either; whether the server adds them is unknown.
- `/attachments` answers with a list, `[{status, id}]`. `status`: `Ok`, `InvalidFileType`, `FileIsTooLarge`,
  `RequestFileNotFound`, `FileIsInfected`, `FileIsTooSmall`. Limit 30 MB (31 457 280 bytes), checked in the client;
  allowed types are decided by the server. Timeout 120 s (15 s for other calls).
- Headers: `Authorization`, `x-profile-id`, `x-class-id`, and JSON content type (multipart for the upload). No CSRF token.

### GET `/attachments/{id}`

Status **200**. Returns the raw file with its real content type (a `.docx` in the test). The `id`
is the GUID from any `attachments[]` array (homework, lessons, mail, news).

---

## 9. News, galleries and notices

### GET `/news`

Status **200** (`[]` or, for one child, one advertisement). Observed: `title`, `body` (HTML), `type` (`commercial`),
`isNew`, `isImportant`, `lastModificationDate`, `attachments[]` and `titleImageId` (GUID); there is **no `id`**.
From the UI only: `galleryId` and the type `SystemInfo`.

### GET `/galleries/{galleryId}`

Not tested (no news). Returns `{…, images: [{id, …}]}`.

### GET `/gallery-images/{imageId}` and `/gallery-images/{imageId}/thumbnail?size=<px>`

Not tested. These return image blobs. A news item's `titleImageId` is loaded through them too. The
app caches them in IndexedDB for 7 days.

### GET `/dashboard-advertisement-messages`

Status **200**, body `null`. When present, it is a dashboard notice. It can be dismissed with
`POST /dashboard-advertisement-messages/hide?id=`.

---

## 10. Surveys and video meetings

### GET `/surveys`

Status **200** (`[]`). Lists surveys. Fields used by the UI:

| Field | Meaning |
|---|---|
| `id`, `title` | |
| `authorName`, `timePublished`, `timeEnded` (deadline) | |
| `isNew` | |
| `status` | `ssid_Active`, `ssid_Finished`, … |
| `currentUserStatus` | `srid_New`, `srid_Started`, `srid_Finished`, … |
| `surveyAnonymityType` | `srid_Anonymous` or `srid_Personalized` |
| `surveyResultsAccessType` | `srid_Anonymized` (results visible), `srid_Forbidden`, `srid_Allowed` |
| `questionCount`, `questions[{questionId}]` | |

### GET `/surveys/{id}`

Not tested. Returns one survey in the same shape as the list.

### GET `/surveys/{id}/results`

Not tested. Returns `{countOfRespondees, countOfFinishedRespondees, percentageOfFinishedRespondees, questionCount,
questions[{questionType, description, answers[{description, percentageOfAllAnswers, countOfAllAnswers,
isSelectedByCurrentUser, isOtherAnswer}]}]}`.

### GET `/survey-questions/{questionId}`

Not tested. Returns `{id, type (qtid_SingleAnswer|qtid_MultiAnswer|qtid_Feedback|qtid_FreeForm), description,
isOtherAnswerOptionEnabled, questionAnswerOptions[]}`.

### GET `/video-meetings`

Status **200** (`[]`). Lists video meetings and invites. Fields: `id`, `subject{text,attachments}`,
`timePeriod{from,to}`, `organizer{firstName,lastName,personType}`, `meetingStatus`
(`active`/`ended`/`deleted`), `currentUserStatus` (`vmid_Confirmed`/`vmid_Pending`/…),
`type.standardType` (`st_vmt_lesson`, `st_vmt_parentTeacherMeeting`, …), `attendantCount`,
`url` and `isSingleSignOn`. If `isSingleSignOn` is true, `url` is relative to `https://my.e-klase.lv`
and must be tokenized through `POST /links/tokenize`.

### GET `/video-meetings/{id}`

Not tested. Returns the same shape plus `attendees[{attendee{id, firstName, lastName, personType, className}, status}]`.

---

## 11. Settings, links and payments

### GET `/user-settings/notifications/{userPublicId}`

Status **200**. Returns the notification preferences per channel. Without an id it returns 405.

```json
{"sms": {"isDiaryAnnouncementNotificationsEnabled": false, "isEvaluationSummaryEnabled": false},
 "email": {"isDiaryAnnouncementNotificationsEnabled": false, "isEvaluationSummaryEnabled": false,
           "isCommunicationNotificationsEnabled": false, "isIncomingMailMarkedAsRead": false},
 "pushNotifications": {"isDiaryAnnouncementNotificationsEnabled": true, "isBehaviorEntryNotificationsEnabled": true,
                       "isEvaluationNotificationsEnabled": true, "isNonAttendanceNotificationsEnabled": true,
                       "isHomeTaskNotificationsEnabled": false, "isCommunicationNotificationsEnabled": true}}
```

### GET `/links`

Status **200**. Returns external systems and school-defined links.

| Field | Meaning |
|---|---|
| `remoteSystemsLinks[]` | `{name, url, isSingleSignOn}`, e.g. Uzdevumi.lv via `https://my.e-klase.lv/Auth/OAuth/RemoteApp?client_id=…` |
| `schoolLinks[]` | `{name, url, isSingleSignOn}`. These are school-published links, e.g. the weekly timetable-change spreadsheet. |

SSO links are opened via `POST /links/tokenize {url}`, which returns `{url}` (a one-time
authenticated URL).

### GET `/payment-options`

Status **200**. Lists the premium subscription offers.

| Field | Meaning |
|---|---|
| `type` | `recurring`, `year`, `month`, `sms`, `nextYear` |
| `title`, `label`, `description`, `periodName`, `pricePeriodDescription`, `buttonLabel` | Display text |
| `currentPrice`, `previousPrice` | e.g. `"3.59€"` |
| `paymentMethods[]` | `card`, `seb_ob_lv`, `swed_ob_lv`, `luminor_ob_lv`, `citadele_ob_lv` |
| `recurringEndDate`, `recurringMaxEndDate` | For `recurring` |

---

## 12. Preschool and special plans

| Path | Status | Notes |
|---|---|---|
| GET `/preschool-education-plans` | 200 `[]` | Preschool weekly plans: `{datePeriod, studentMessage, content{text,attachments}, notes, achievableValuesAndVirtues[], achievableResults[{skills[]}], transversalSkills[]}` |
| GET `/preschool-special-needs-evaluations` | 403 | `{disciplines[{optionNames[], criteriaSubmissions[]}], parentStatuses[{personType, hasApproved}]}` |

---

## 13. Write endpoints (not tested)

These were read from the bundle only and **never called**. Bodies are shown as they appear in the
code. All of them use `Authorization` plus the profile headers.

| Method | Path | Body / params | Purpose |
|---|---|---|---|
| POST | `/user/profiles/sync` | none | Refresh the profile list (called before `/user/profiles/by-year`) |
| POST | `/user/profiles/switch` | `{profileId, classId}` (identity) | Switch the active profile |
| POST | `/user/username` | `{username}` | Change username |
| POST | `/user/email` | `{emailAddress}` | Change e-mail |
| POST | `/user/password` | `{currentPassword, newPassword, newPasswordConfirmation}` | Change password. Errors: `CurrentPasswordInvalid`, `NewPasswordInvalid` |
| POST | `/phone-numbers/creation-request` | phone form (number, optional `personType`) | Add a phone number |
| POST | `/phone-numbers/change-request` | phone form | Change a phone number |
| POST | `/user/terms-and-conditions/accept` | none | Accept the terms |
| POST | `/family-members` | `{personalIdentityNumber}` | Parent links a student; returns `{joinedStudents[]}` |
| POST | `/student-join-offers/remind-later` | none | |
| POST | `/student-join-offers/decline` | `{userPublicId, reason}` | Reasons: `pending-student`, `doesnt-attend-this-school`, `other` |
| POST | `/user-unseen-events/reset` | `{eventTypes: [...]}` | Clear "new" badges (`Evaluation`, `BehaviorEntry`, `DiaryNote`, `NonAttendance`, `News`) |
| POST | `/technical-support` | `{senderEmailAddress, senderPhoneNumber, requestText}` | Contact support |
| POST | `/dashboard-advertisement-messages/hide?id=` | none | Dismiss a dashboard notice |
| POST | `/attachments` | multipart/form-data: `uploadOrigin` (`mail` or `hometask`), `files` | Upload one attachment; returns `[{status, id}]` (§8) |
| POST | `/home-tasks/{id}/messages` | message (HTML text and attachment ids) | Answer a home task; returns the updated `messageThread` |
| POST | `/links/tokenize` | `{url}` | Returns `{url}`: a one-time SSO URL |
| PATCH | `/video-meetings/{id}/current-user` | `{isAttending: bool}` | Accept or decline a meeting |
| POST | `/mail/messages` | `{subject, body, previousMessageId, messageType, recipients[], attachments[]}` (§8) | Create a draft; returns `{id, body}` |
| PUT | `/mail/messages/{id}` | same as above | Update the draft |
| PUT | `/mail/messages/{id}/send` | same, with `recipients[{id, name}]` | **Send mail** |
| PATCH | `/mail/messages/read` | `{messageIds: [int]}` | Mark as read |
| PUT | `/mail/messages/read-all` | none | Mark all as read |
| PATCH | `/mail/messages` | `{isDeleted: true\|false, messageIds}` | Delete or restore |
| PATCH | `/mail/messages` | `{followUpStatus, messageIds}` | Flag a message |
| POST | `/mail/messages/delete-permanently` | `{messageIds, folderType}` | Delete permanently |
| POST | `/surveys/{id}/seen` | none | Mark a survey seen |
| POST | `/surveys/{id}/answers` | `{surveyId, questionId, textValue, selectedAnswerOptions[], isOtherAnswer}` | Answer one question |
| POST | `/surveys/{id}/finish` | none | Submit a survey |
| POST | `/non-attendance-applications` | `{datePeriod{from,to} (YYYY-MM-DDTHH:mm:ss.SSS), applicationText, isCateringCanceled?}` (§7) | Parent applies for an absence; returns the application. Error `NonAttendanceRequestPeriodOverlaps` |
| DELETE | `/non-attendance-applications/{id}` | none | Cancel an application (§7) |
| PUT | `/non-attendance-applications/{id}/catering` | none | Send a failed meal refusal again (§7) |
| PUT | `/user-settings/notifications` | the full settings object (as returned by GET) | Update notification settings |
| POST | `/user-settings/ads` | `{isAdvertisingEnabled}` | |
| POST | `/user-settings/commercial-news` | `{isCommercialNewsSubscriber}` | |
| POST | `/user-settings/subscription-payments/sms/cancel` | none | Cancel the SMS subscription |
| POST | `/user-settings/subscription-payments/card/cancel` | none | Cancel the card subscription |
| POST | `/bank-payments/start` | `{paymentMethod, paymentOption, postPaymentReturnLink, isRecurringPayment, recurringPaymentEndDate}` | Start a payment; returns `{link}` |
| POST | `/sms-payments` | `{isRecurringSubscriber}` | SMS subscription |
| POST | `/preschool-special-needs-evaluations/approve` | none | |
| POST | `/individual-support-plans/acknowledge` | none | |

---

## 14. Enumerations

These enum values were extracted from the bundle.

| Name | Values |
|---|---|
| personType | `Student`, `Mother`, `Father`, `OtherResponsiblePerson` |
| lessonTypeId | `ltid_Lesson`, `ltid_Test`, … (`lesson.type.name` holds the Latvian label, e.g. `Mācību stunda`, `Pārbaudes darbs`) |
| period typeCode | `ptid_Year`, `ptid_Semester`, `ptid_Month` |
| grading scale | `Numeric`, `Percent`, `AchievableResult`, `Weighted` |
| discipline type | `MandatoryContent`, `InterestEducation`, `OptionalLesson`, `ExtendedDay` |
| absence `type` | `s` (sickness), `c` (other) |
| absence excuse type | `Unjustified`, `Sickness`, `Other` |
| behaviour type | `positive`, `negative` |
| mail folder | `standardType_fmft_inbox`, `_unread`, `_followUp`, `_deleted`, `_drafts`, `_sent` |
| mail search | `standardType_mfst_author`, `standardType_mfst_subject` |
| mail status | `unread`, `read`, `replied`, `forwarded` |
| mail followUpStatus | `none`, `marked`, `compleated` |
| mail messageType | `mdt_new`, `mdt_reply`, `mdt_forward` |
| survey status | `ssid_Active`, `ssid_Finished`, `ssid_Deleted`, `ssid_Draft`, `ssid_Inactive` |
| survey user status | `srid_New`, `srid_Started`, `srid_Finished`, `srid_Completed`, `srid_Deleted` |
| question type | `qtid_SingleAnswer`, `qtid_MultiAnswer`, `qtid_Feedback`, `qtid_FreeForm` |
| video meeting type | `st_vmt_meeting`, `st_vmt_parentTeacherMeeting`, `st_vmt_lesson`, `st_vmt_individualConversation`, `st_vmt_other` |
| video meeting user status | `vmid_None`, `vmid_Confirmed`, `vmid_Declined`, `vmid_Pending`, `vmid_Canceled`, `vmid_Deleted` |
| `cateringRequest.statusType` | `New`, `Error`, `Confirmed`, `Canceled` |
| `cateringRequest.destinationSystemType` | `Riga`, `Milly`, `None` |
| unseen event types | `Evaluation`, `BehaviorEntry`, `DiaryNote`, `NonAttendance`, `News` |
| payment methods | `card`, `seb_ob_lv`, `swed_ob_lv`, `luminor_ob_lv`, `citadele_ob_lv` |
| error codes | `FamilyMemberHasNoProfiles`, `AccessTokenRevoked`, `ProfileNotAvailable`, `PremiumSubscriptionRequired`, `NonAttendanceRequestPeriodOverlaps`, `NonAttendanceRequestStudyYearEnded` |

---

## 15. Frontend routes that are not API paths

These constants in the bundle are **SPA routes** on `family.e-klase.lv`, not API endpoints. Each
was checked with GET against the API and returned **404**:

`/faq`, `/terms-and-conditions`, `/partners`, `/subscription`, `/school-links`, `/overview`,
`/home`, `/mail`, `/other`, `/diary` (as a route), `/profile-selection`, `/student-join-offers`
(also a route).

The school links are served by the API `/links` endpoint as `schoolLinks`. The FAQ and terms
pages are static frontend content.

Legacy server-rendered paths on `my.e-klase.lv` that are referenced inside mail bodies:

| Path | Purpose |
|---|---|
| `/Family/ReportPupilMarks/Get` | Grade report |
| `/Family/PupilMarksFinal?parameters=` | Final grades |
| `/Attachment/Get/<id>` | Attachment |
