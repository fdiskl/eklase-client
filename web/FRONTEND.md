# Frontend guide

React 19 + TS + Vite, react-router, TanStack Query. Cloudflare Pages Functions in `functions/` do login and proxy
`/api/ek/<path>` (GET, plus an allowlist of mail and absence-application writes) → `https://my.e-klase.lv/family/api/<path>` (with automatic token refresh).
API reference: `../docs/API.md`. Sample responses (personal data, git-ignored) live locally under
`../explore/samples/*.json`.

## Layout
- `src/lib/api.ts` — `ek<T>(path, params)` GET JSON, `download()`, `downloadAttachment()`, profile/year selection.
- `src/lib/format.ts` — `num()` (decimal commas), dates (`fullDate`, `relativeDay`, `weekdayShort`, `dayMonthShort`,
  `time`, `isoDate`, `startOfWeek`, `addDays`), `stripHtml`, `plural`.
- `src/lib/types.ts` — shared types (`User`, `Attachment`, `RichText`). Feature types go in the feature folder.
- `src/lib/queries.ts` — `queryClient`, `useUser()`.
- Caching: data lives in IndexedDB (`src/lib/persist.ts`; restored at once, refetched in the background). The app's own
  files are cached by a service worker (`sw/sw.js`, stamped with the build's file list into `dist/sw.js` by the
  `serviceWorker` plugin in `vite.config.ts`; production builds only): pages get the stored index.html at once while a
  fresh one is fetched for next time, `/assets/*` are cache first, `/api/*` is never touched. So a deploy reaches a user
  on their second load after it.
- `src/ui/FileViewer.tsx` — `openAttachment(a)` / `openFile({path, params, name})` show a file in a modal (PDF via pdf.js,
  .docx via docx-preview, images, text, audio/video; anything else offers a download). Renderers load lazily from `FilePreview.tsx`.
  Attachments open here (chips also get a direct-download button with a mouse). PDF/docx/images zoom and pan via
  `Zoomable` (pinch, double tap, Ctrl+wheel); the modal is full screen on phones (`Modal fill`).
- `src/ui/` — shared components: `Grade`, `Page`/`Section`, `Ruled`/`Row`, `Rich`/`Attachments`,
  `Loading`/`Empty`/`ErrorState`/`Query`, `Modal`, `Segmented`/`Button`/`Mark`/`Tag`/`Chevron`.
- `src/app/` — shell, nav, login, routes. `src/features/<name>/index.tsx` default-exports each page.
- `src/app/Landing.tsx` — signed out in a browser, phones included, Login shows this landing page unless disabled
  (`VITE_DISABLE_LANDING=1` at build time or `DISABLE_LANDING=1` on the standalone server) or the user chose "Tikai
  pieslēgšanās lapa" in Profils › Pielāgošana (`ek.loginOnly`, synced; remembered for the signed-out page on logout).
  The bare login has an "Atvērt sākumlapu" button when the landing page is available; it is a lazy
  chunk, preloaded from main.tsx so the bare form never flashes first; Telegram starts on the form alone. It is
  drawn as an exercise book: a cover in the theme's accent (`.cover` in `Landing.module.css`; dark themes get a deep
  mix) with the form as its label, and a back cover. `LandingDemo.tsx` is the app window in the hero: four `NAV` pages
  with invented data, switched by click or by their number keys; below 900px (`PHONE`) it is the app's phone layout. `LandingCalendar.tsx`
  is the diary's week that, on a click, turns into a Google, Outlook or Apple lookalike (no logos), the lessons moving to their times. The theme
  shelf calls `setAppearance` (the choice is kept and syncs after login), and the board copies the Today `PRESETS`
  (keep in step). Update it when a section gains something worth telling.
- Routes are `/`, `/diary/*`, `/grades/*`, `/tests/*`, `/attendance/*`, `/mail/*`, `/profile/*`, so a feature may use
  nested `<Routes>` or search params for sub-views (keep URLs shareable: selected week, message id, subject).

## Design v3
Grounded in the subject: white exercise-book paper, ballpoint blue for actions, highlighter for what's urgent; subjects
carry the colour and everything else stays quiet.
- **Stack**: Tailwind v4 + shadcn/ui (`src/components/ui`, Radix, lucide icons, `cn` from `@/lib/utils`; alias `@/` = `src/`).
  Add components with `npx shadcn@latest add <name>`. Tailwind colours map to `src/styles/tokens.css` (see `app.css`):
  `bg-card`, `text-muted-foreground`, `bg-muted`, `bg-accent` (hover), `bg-primary`, `border`, `bg-urgent`, `text-grade-top|good|mid|low`.
  Never raw colours. Existing CSS Modules are fine; they are unlayered, so they beat utilities on the same element.
  `dark:` follows the active theme (`data-dark` on `<html>`), not the system.
- **Themes** (`src/lib/theme.ts`, list in `src/lib/themes.ts`): a theme is ~10 base colours (bg, surface, text, sub,
  accent, hl, red/green/blue/yellow, optional 12 subject colours); `tokens()` derives every token in `tokens.css` and
  `applyAppearance()` sets them inline on `<html>` before the first render (`initAppearance()` in main.tsx). Profile ›
  Izskats (`#izskats`, `profile/Appearance.tsx`) picks a theme, "Automātiski" (light/dark pair by system) or one of the
  user's own (`mine`, up to 20; shared as an `NK1.…` code, `themeCode`/`parseThemeCode`), plus an accent and highlighter
  over any ready theme (`tinted()`), font (`src/lib/fonts.ts`, downloaded when picked), text size, corners, spacing
  (`--spacing`, so size things in Tailwind units, not px), page pattern (`data-pattern`, on `.page-sheet`) and motion
  (`data-still` = reduced motion). Synced (`ek.appearance`). New themes must pass the contrast check
  (text ≥ 7 on bg/surface, sub ≥ 4.5, accent and grade colours ≥ 3). Telegram's header follows via the `ek-theme` event.
- **Menu** (`src/app/nav.ts`, Profils `#izvelne`): `useNav()` gives the sections in the user's order without the hidden
  ones, and which are phone tabs (`tabs`) and which go under "Vairāk" (`more`): the first four, unless the user arranged
  the phone bar on its own (`app/DockEditor.tsx`, Profils `#josla` (a row under Pielāgošana on a phone, via the Izvēlne dialog on a desktop) or a long press on the bar). `NAV` is only the full default list. The
  start page redirects only when the app is opened at "/" (`Home` in App.tsx). Synced (`ek.nav`).
- **Name and avatar** (`src/lib/me.ts`, Profils `#vards`): nickname, emoji (`<Avatar>`) and the app's title. Synced (`ek.me`).
- **No undo toasts from a dialog**: the overlay covers the toast's button. Offer undo inside the dialog (see Izskats).
- **Today board** (`src/features/today/layout/`): Today is a list of blocks the user arranges (Pielāgot button:
  drag, add, per-block variant/title/frame/width/visibility/options, columns, spacing, presets), stored on this device
  (`ek.todayLayout`). Block types are `BlockDef`s (`layout/types.ts`) registered in `layout/registry.ts`
  (`blocks/core.tsx` = the original modules, `blocks/extra.tsx` = the rest). A block reads page data with `useToday()`,
  wraps itself in `<Module>` (which applies the user's title/frame/fold) and, when empty, returns null, or
  `<EmptyBlock>` while `editing`.
- **Widgets** (`blocks/widgets.tsx`): Piezīme (note) and Darāmie darbi (to-do list) are written on the board itself.
  Their contents are not in the layout but in `features/today/widgets.ts` (`ek.widgets`, by block id), a synced store
  with `merge`: notes keep the newest text, to-do items merge one by one (newest change wins, deletions are tombstones
  for 60 days). Notes from before keep their old `options.text` as a fallback until edited.
- **Sync & DB consent** (`src/lib/privacy.ts`, `src/app/DbConsent.tsx`, `src/features/profile/Privacy.tsx`, `src/lib/sync.ts`, `functions/api/prefs.ts`, D1): on first login, `DbConsentPrompt` asks before writing anything to the server DB (`prefs`, `class_stats`, `calendars`). The choice is kept per device and in `prefs` when any storage option is enabled; existing synced preferences count as prior opt-in and suppress the prompt. Users can toggle each item or wipe their server data in Profile `#datubaze`. `api/ek` only captures `class_stats` when `x-share-stats: 1` is sent. Stores made with `store(key, v, { sync: true })` follow the account when `prefs` sync is enabled; add the key to `KEYS` in `prefs.ts` with a size cap. Pulls at login, on returning to the app and every minute while visible; pending uploads flush when the page is hidden. Give `merge` to stores two devices may edit at once.
- **Privacy policy and terms** (`src/app/Legal.tsx`, `/privatums` and `/noteikumi`): public pages, shown by `App` before the
  sign-in check; link to them with `LegalLinks` or plain `<a>` (never router links). The policy describes what is stored:
  when `migrations/`, `KEYS` in `functions/api/prefs.ts` or the consent options change, update the text and `EFFECTIVE`.
- **"Kas mainījies"** (`src/lib/changes.ts`): Today hands each freshly fetched diary week to `recordWeeks`, which compares it with
  the last snapshot on this device and logs what differs. Compared by fetch time, so an older cached copy never counts;
  wiped with the cache on logout. Blocks added with it: `countdown` (dates in `src/lib/holidays.ts`, add each new school year)
  and `focus` (state in `today/focusTimer.ts`; `FocusWatcher` in the shell says when time is up).
- **Study plan** (`tests/StudyPlan.tsx`): steps are to-do items with `due` and `src` (the test's key) in the first to-do block on
  Today; one is added when there is none.
- **Goals** (`grades/goals.ts`, synced `ek.goals`): one target average per discipline id, always for the subject's main average.
- **Links to a lesson**: `lessonLink()` (`diary/link.ts`) gives `/diary?week=…&l=…`, which opens that lesson.
- **Calendar** (`src/lib/calendar.ts`; the text itself in `src/lib/ics.ts`, shared with the server, so no DOM there): `.ics` files, prefilled Google
  and Outlook event pages (their addresses can't carry a reminder), and subscriptions. The UI is in `features/calendar`:
  `<AddEvent>` adds one test or homework (day, time and reminder editable), `<CalendarModal kind>` is for all tests or the lessons. Anything
  new for calendars goes through one of them, so the user always picks the calendar. Subscriptions are opt-in: `CalendarSync` in the
  shell sends upcoming tests, or three weeks of lessons, to `/api/calendar` (D1 `calendars`) whenever the app is open, and
  calendars read `/api/calendar/<token>.ics`. The server never asks E-klase itself, so nothing changes while the app stays closed.
- **The week's picture** (`diary/WeekShare.tsx`, canvas; printing shows only it through `.print-only`). Telegram can't save
  generated files, so `.ics` files are hidden there.
- **Skolas ziņas** (`features/news`): news, surveys, meetings, read only. The menus list it only when the school has something there
  (`optional` in `NAV`). Shapes are unverified: no real answer has been seen yet. The same goes for homework answers (`diary/Answers.tsx`).
- **Installing**: `public/manifest.webmanifest`, icons in `public/icons` (made from `favicon.svg`), `src/lib/install.ts`.
- **Modals, not side panels**: all detail views open in `<Modal>` (`src/ui/Modal.tsx`). Toasts: `toast()` from `sonner`. Open state lives in the URL where it
  should be shareable (`?g=` grade, `/profile#zvani`). Pages that show `LessonSheet` also mount `<GradeSheet />`.
- **Wrappers** in `src/ui`: `Page` (`wide` = full window; the title row is 44px on every page so titles never jump, actions stay beside it), `Card`, `Row/Ruled`, `Segmented`, `Button`, `Mark`, `Tag`, `Grade`, `Query`.
- **Subject colours** (`src/lib/subjects.ts`): `subjectStyle(name)` sets `--subj`; `subjectColor(name)` for SVG; `<SubjectDot>`/`<Subject>`.
  Call `useSubjectColors()` in components that render colours. A subject may have any colour and an emoji (Profils
  `#krasas`, synced): `<SubjectDot>` shows the emoji itself; where there is no dot put `<SubjectIcon>` before the name.
- **Grades** (`<Grade>`): coloured by value (9–10 green, 7–8 blue, 5–6 amber, 1–4 red, grey for n/AP/ns). Tests are solid.
  Percentages and 1–10 are separate averages, never mixed; the one combined figure is labelled as our estimate (see `grades/stats.ts`).
  Grades URL params: `?s=` subject modal, `?t=` its tab, `?v=` view, `?p=` period.
- **Weights** (`src/lib/weights.ts`): a weighted grade's weight comes only from `/evaluations/{id}`, fetched per
  weighted grade and kept a day. `<Grade id weighted>` shows it as a badge (scales icon + "15%") beside the pill;
  list rows keep the pill bare and put `<WeightBadge>` by the date. Dense rows (`compact`) mark it with a small weights badge on the
  pill's corner instead. On phones the Grades subject rows show one scale only (the Atzīmes/Procenti switch, no
  fallback: a subject with none of it shows nothing there): its average and its last 5 grades; the plain average under a weighted one is shown only when Profile › "Parastā vidējā" is on (`grades/prefs.ts`, synced `ek.plainAvg`); the weighted average is the main figure everywhere (headline, subject modal, rows), the plain one is the fallback where there are no weighted grades. Weighted average and calculator: `stats.ts`
  (`weightedItems`, `weightedMean`, `lowestNeeded(..., w)`).
- **Highlight** (`--hl`, `<Mark>`) only for urgent things: today, a test within 2 days, unread.
- **Bell times** (`src/lib/local.ts`): `useBells()` is always set: the user's own (Settings, this device), else E-klase's `/lesson-times`, else `DEFAULT_BELLS`. No "set your bells" prompts outside Settings.
- **Keyboard shortcuts** (`src/app/shortcuts.ts`): actions live in `ACTIONS` with a default key; users rebind them in
  Profile (`#isinajumi`, stored on this device). A page runs its handlers with `useShortcuts({ "week.prev": fn })`.
  Shortcuts are skipped while typing or while a dialog is open; `?` lists them.
- **Search / command palette** (`src/app/CommandPalette.tsx`, lazy, mounted by Shell only while open): Ctrl/Cmd+K and `/`
  (actions `search`, `search.alt`), a rail button on desktop, a row on the phone "Vairāk" page; `openSearch()` opens it from
  anywhere. It reads queries the pages already use (journals, test schedule, inbox), plus the school year's
  diary once three letters are typed (`diaryIndex.ts`: homework and topics), and matches without diacritics.
  A new page, profile section or action goes in its `PAGES`/`SECTIONS`/"Darbības" lists.
- **Local data** (`src/lib/local.ts`): own bell schedule and homework done state.
- **No homework**: `homeworkByDue` skips entries whose whole text only says nothing was set ("Nav uzdots.") and that have no files.
- **Charts on Atzīmes** draw the weighted average where there is one (`trend(..., weights)`), else the plain one; the legend names
  which. The overview shows the grade and the percentage chart together on every screen, never folded or behind a switch.
- **Lessons are never merged**: the diary and Today show each period on its own (`singles()`), with topic and homework in full.
- Type: Onest only. Sentence case, no all-caps labels, no decorative gradients, no middle-dot meta strings, no "→" in links.
- **Sheet on a desk** (Shell): on desktop the page is one rounded sheet (`bg-background`, `--r-xl`) inset on the
  `--desk` colour (derived per theme in `tokens()`; darker than bg in both modes), which the nav rail sits on; the
  current rail item is a piece of that sheet. Phones get a floating tab bar (`--tabbar-h` + `--tabbar-gap`), the
  current tab's icon in a pill. Content inside the sheet keeps using `bg-background`.
- `flat:` (app.css) is a phone held sideways (≤480px high): low tab bar with labels beside the icons, tighter dialogs. Size
  things that must grow with the user's text size in rem, and break dense rows on container width (`@min-[45rem]:`), not on
  the viewport: at "Ļoti liels" the same window has a quarter less room.
- **Fitted week** (`WeekGrid` mode `fit`): cards pass `compact` markers (weight as a corner badge, no "PD" beside a graded
  test); under 9rem wide the markers go below a one-line name.
- Motion only in response to the user (the landing page is the exception: it has entrances on load and on scroll, all
  in the last part of `Landing.module.css`, none with reduced motion). Mobile first (390px), desktop ≥900px with left rail. Touch targets ≥ 44px on touch.
- Copy is Latvian, plain and specific. No captions that restate the title, the control or the chart; keep a line only when it
  says something the screen doesn't (limits, privacy, errors, why two numbers differ).

## Speed
- A page should be ready once the calls it needs have answered; check with `node scripts/bench.mjs` (see `PERF.md`).
- Lazy components that may be preloaded go through `preloadable()` (`lib/preloadable.tsx`), never bare `React.lazy`, which
  holds the fallback ~300 ms even when the code is already there. A new page is added in `ROUTES` (`app/preload.ts`).
- Requests queue behind the first one (token refresh) only when the `ek_ok` cookie is gone; with it, page data starts
  together with `/user`.

## Telegram Mini App
The same build runs inside Telegram (`src/lib/telegram.ts`). A launch from Telegram (`#tgWebApp…` in the URL) loads
Telegram's SDK before rendering; the plain website never downloads it. Check with `inTelegram()` / `tg`.
- `startapp=<section>` in a `t.me/<bot>/<app>` link opens that section (`grades`, `mail`, …).
- Telegram's back button closes the open dialog (it sends Escape), else goes back in the app's history (`TelegramBack`).
- Header and background follow `--paper`; vertical swipes don't close the app; external links go through `openLink`.
- Requests carry `x-embed: 1`: session cookies become `SameSite=None; Partitioned` so they also work in Telegram Web's
  iframe. Logout and writes check Origin.
- Downloads: blob links do nothing in Telegram's webviews. `download()`/`saveFile()` ask the proxy for a link instead
  (`x-link: 1`): `/api/file?k=…` holds the URL and access token, sealed with AES-GCM under the `FILE_LINK_KEY` secret,
  valid 5 minutes and for that one file. Telegram then downloads it. Without the secret, downloads fall back to blobs.
- Setup: `npx wrangler pages secret put FILE_LINK_KEY` (any long random string; `.dev.vars` locally); in @BotFather,
  `/newapp` (or the bot's menu button) with the deployment's URL.

## Data notes
- Many numbers are strings with decimal commas → `num()`. Empty lists may be `null` → `?? []`. Text is HTML → `<Rich>`.
- Dates are zone-less local time. Query params are `YYYY-MM-DD`.
- `ek()` throws `ApiError` (status/type/code) or `AuthError`; `<Query q={...}>` handles loading/error for you.
- Free accounts (no "Ģimenes komplekts") get 403 `code: PremiumSubscriptionRequired` on journal reports, the grade
  summary and ratings (`isPremiumError`). Never show that as an error: `ekOr(path, params, fallback)` asks once per page
  load and then answers from the fallback. Journal reports and the summary are rebuilt from the diary (`fromDiary: true`),
  and an empty test schedule is filled from diary lessons marked as tests. Per-grade class results (`/evaluations/{id}`)
  and test reports are free, so they need nothing. Test with a free account too.
- Shared class statistics (`functions/_classStats.ts`, D1 `class_stats`, `src/features/grades/shared.ts`): the proxy keeps
  the class part of premium accounts' `/journal-reports` and `/evaluation-ratings` answers (class averages and the
  anonymous sorted list of classmates' averages; never the uploader's own values or which entry was theirs).
  `/api/class-stats` returns them for the caller's own class and journals (both asked from E-klase with the caller's
  token). Free accounts get them merged into the diary-built reports and ratings, their own average placed in the list
  (`placeMine`), so the "Klasē" views work unchanged; the grades page has a help button (`SharedHelp.tsx`) saying so.
- A grade or test whose class results hold only the student (`gradeClass` in `shared.ts`, usually only they are marked
  yet) shows just their own result, for every account: no "1. vieta no 1", no class average equal to theirs.
- Read-only, except mail and a parent's absence applications: the proxy (`functions/api/ek`, `WRITES`) forwards only draft
  create/update/send, attachment upload, `PATCH /mail/messages/read` (an unread message is marked read when opened,
  `useMarkRead`), and create/cancel/resend-meal-refusal under `/non-attendance-applications`;
  every other write is refused. Use `ekWrite`/`ekUpload`, never retry a send, and send only on an explicit click (`isUncertain()` = may have gone through).

## Accounts on one device
- `src/lib/account.ts`: everything in localStorage is stored as `<key>@<account>`, so people sharing a device never see,
  or upload, each other's notes and settings. `store()` does this by itself; raw localStorage must go through `keyFor()`.
- Signing in as someone else and signing out reload the page, so no module keeps the previous account's values.
  `/api/prefs` names the account and refuses a write meant for another one.

## Parents
- A parent has one E-klase profile per child and school. `src/lib/children.ts` lists the children (`useChildren`) and
  switches (`switchProfile`); the switch is only the `x-profile-id`/`x-class-id` headers. Without them E-klase answers for
  an arbitrary old profile, so `ChooseChild` asks first when nothing is stored.
- `/user` carries the child's name with the parent's role: check `isParentUser`, and use `said(student, parent)` for copy
  that says "tavs"/"tu" about the student.
- Anything a parent writes or keeps about a child (notes, to-dos, homework ticks, pinned links, bells, goals, change log,
  query cache) is stored per child: use `childScope()`. Looks, menu and block layout are the parent's own, for all children.
- Each tab keeps its own child (`getProfile` is in memory), so switching in one never redirects another.
- Absence applications: `features/attendance/applicationData.ts` and `Applications.tsx`. 403 = this school doesn't take
  them. The write calls follow the official app's code (`docs/API.md`, section 7) but have never been tried for real:
  don't test them on a real account, because the school and the caterer see them.
- Demo: `npm run dev:mock`, then `/?mock=parent` (or log in as `vecaks`). Three children: with catering, without catering,
  and a school that takes no applications. A reason containing `kļūda` makes the meal refusal fail.

## Checking your work
`npm run build:all` must pass (tsc strict across app, functions, and standalone server). When several builds run in parallel (worktrees sharing node_modules), use `npx tsc -p tsconfig.app.json --noEmit && npx vite build` instead. Run locally without Cloudflare Workers via `npm run build:all && PORT=<yourPort> npm start` (or with Wrangler: `npx wrangler pages dev dist --port <yourPort>`), then
`EKLASE_USER=.. EKLASE_PASS=.. node scripts/shot.mjs http://localhost:<port> <outDir> /path ...` (phone + desktop;
`SHOT_DARK=1` for dark) and look at the PNGs. Rebuild after changes; both servers serve `dist/`.
