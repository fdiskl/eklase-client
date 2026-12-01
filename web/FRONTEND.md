# Frontend guide

React 19 + TS + Vite, react-router, TanStack Query. Cloudflare Pages Functions in `functions/` do login and proxy
`GET /api/ek/<path>` → `https://my.e-klase.lv/family/api/<path>` (with automatic token refresh).
API reference: `../docs/API.md`. Sample responses (personal data, git-ignored) live only in the main checkout:
`/home/mmss/eklase/explore/samples/*.json`.

## Layout
- `src/lib/api.ts` — `ek<T>(path, params)` GET JSON, `download()`, `downloadAttachment()`, profile/year selection.
- `src/lib/format.ts` — `num()` (decimal commas), dates (`fullDate`, `relativeDay`, `weekdayShort`, `dayMonthShort`,
  `time`, `isoDate`, `startOfWeek`, `addDays`), `stripHtml`, `plural`.
- `src/lib/types.ts` — shared types (`User`, `Attachment`, `RichText`). Feature types go in the feature folder.
- `src/lib/queries.ts` — `queryClient`, `useUser()`.
- `src/ui/` — shared components: `Grade`, `Page`/`Section`, `Ruled`/`Row`, `Rich`/`Attachments`,
  `Loading`/`Empty`/`ErrorState`/`Query`, `Sheet`, `Segmented`/`Button`/`Mark`/`Tag`/`Chevron`.
- `src/app/` — shell, nav, login, routes. `src/features/<name>/index.tsx` default-exports each page.
- Routes are `/`, `/diary/*`, `/grades/*`, `/tests/*`, `/attendance/*`, `/mail/*`, `/profile/*`, so a feature may use
  nested `<Routes>` or search params for sub-views (keep URLs shareable: selected week, message id, subject).

## Design v2: "clear modules, coloured subjects"
Based on research into well-liked school-diary apps (Papillon for Pronote, reFilc/Firka for KRÉTA, MyStudyLife, Untis):
a colour per subject used everywhere, grades colour-coded by value, a dashboard home, a timetable with times,
homework you can tick off, a big average with its trend, and highlight only for what's urgent.
- **Subject colours** (`src/lib/subjects.ts`): `subjectStyle(name)` sets `--subj` on a subtree; `subjectColor(name)` for
  SVG; `<Subject name>` / `<SubjectDot name>` from `src/ui/Card.tsx`; `<Row subject=…>` draws a colour stripe. Users can
  override colours (Profile). Call `useSubjectColors()` in components that render colours so they update.
- **Grades** (`<Grade>`): pills coloured by value — green 9–10, blue 7–8, amber 5–6, red 1–4, grey for n/AP/ns.
  Tests are solid. `gradeBand()` / `gradeColor()` for charts.
- **Cards** (`<Card title action flush>`): modules on a page (dashboard widgets, grouped lists). One level; never nest.
  Rows inside cards are separated by thin rules.
- **Highlight** (`--hl`, `<Mark>`, `Row marked`) only for urgent things: today, a test within 2 days, unread.
- **Local data** (`src/lib/local.ts`): bell schedule (`useBells`, `lessonTimeLabel`, `lessonNow`) and homework done state
  (`useHomeworkDone`). E-klase has no lesson times; times show only if the user set them in Profile.
- Tokens in `src/styles/tokens.css` — CSS variables only, never raw colours. Accent `--accent` for links/selection.
- Type: Commissioner only. Key numbers big and bold (averages, counts). Sentence case, no all-caps labels.
- Show less text by default: topics and descriptions go in the detail sheet; lists show subject, room/time, one line.
- Motion only in response to the user. Mobile first (390px), desktop ≥900px with left rail. Touch targets ≥ 44px.
- Copy is Latvian, plain and specific. Per-component CSS Modules beside the component.

## Data notes
- Many numbers are strings with decimal commas → `num()`. Empty lists may be `null` → `?? []`. Text is HTML → `<Rich>`.
- Dates are zone-less local time. Query params are `YYYY-MM-DD`.
- `ek()` throws `ApiError` (status/type) or `AuthError`; `<Query q={...}>` handles loading/error for you.
- Read-only app: never call POST/PUT/PATCH/DELETE endpoints.

## Checking your work
`npm run build` must pass (tsc strict). When several builds run in parallel (worktrees sharing node_modules), use `npx tsc -p tsconfig.app.json --noEmit && npx vite build` instead. Run locally: `npx wrangler pages dev dist --port <yourPort>`, then
`EKLASE_USER=.. EKLASE_PASS=.. node scripts/shot.mjs http://localhost:<port> <outDir> /path ...` (phone + desktop;
`SHOT_DARK=1` for dark) and look at the PNGs. Rebuild after changes; wrangler serves `dist/`.
