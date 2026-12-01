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

## Design: "exercise book"
A Latvian student's paper diary, digitised. Cool squared-paper ground, fountain-pen navy ink, **teacher-red
handwriting reserved for grades** (`<Grade>`; tests get a hand-drawn circle), **highlighter yellow reserved for tests
and today** (`<Mark>`, `Row marked`). Everything else is quiet.
- Tokens in `src/styles/tokens.css` — use the CSS variables, never raw colours. Dark mode comes free if you do.
- Lists are ruled lines (`<Ruled>`/`<Row>`), not stacks of cards. Hierarchy comes from rules, weight and space.
  `--sheet` surfaces are for things that are genuinely a page (a diary day, a message), not every group.
- Commissioner for everything; Kalam only inside `<Grade>`. No all-caps labels, no eyebrow labels above headings,
  no "A · B · C" meta strings, no decorative numbering, no arrows on buttons. Sentence case.
- Motion only in response to the user (opening a sheet, switching a week). No entrance animations.
- Mobile first (390px): tab bar at bottom; desktop ≥900px has a left rail. Touch targets ≥ 44px. Visible focus.
- Copy is Latvian, plain and specific. Empty states say what's missing and what to do; errors say what failed.
- Per-component CSS Modules (`X.module.css`) beside the component.

## Data notes
- Many numbers are strings with decimal commas → `num()`. Empty lists may be `null` → `?? []`. Text is HTML → `<Rich>`.
- Dates are zone-less local time. Query params are `YYYY-MM-DD`.
- `ek()` throws `ApiError` (status/type) or `AuthError`; `<Query q={...}>` handles loading/error for you.
- Read-only app: never call POST/PUT/PATCH/DELETE endpoints.

## Checking your work
`npm run build` must pass (tsc strict). Run locally: `npx wrangler pages dev dist --port <yourPort>`, then
`EKLASE_USER=.. EKLASE_PASS=.. node scripts/shot.mjs http://localhost:<port> <outDir> /path ...` (phone + desktop;
`SHOT_DARK=1` for dark) and look at the PNGs. Rebuild after changes; wrangler serves `dist/`.
