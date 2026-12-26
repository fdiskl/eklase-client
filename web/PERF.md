# Speed work ("each page as fast as the API"), branch `perf/pages`

Goal: a page is ready as soon as the calls it really needs have answered. One commit per step.
Measure: `npx vite build && node scripts/bench.mjs` (`V=1` shows the request waterfall; see the script's header).

## Baseline (API 300 ms, 40 ms per file; ready in ms, depth = calls in a row)
| page | cold ready | depth |
|---|---|---|
| / | 957 | 2 (/user, then data) |
| /diary | 886 | 2 |
| /grades | 1603 | 4 (/user, journals, one report as subscription probe, the rest) |
| /tests | 851 | 2 |
| /attendance | 1151 | 3 (/user, periods, stats) |
| /mail | 1182 | 3 (/user, ids, messages) |
| /news | 839 | 2 |

Warm loads already paint stored data without waiting for any call; only the refresh waits behind /user.

## Steps
- [x] 1. Bench script
- [x] 2. Send /user and the page's data together when the access token is known to be valid (`ek_ok` cookie)
- [x] 3. Grades: remember that the subscription answers, so reports don't wait for a probe (`ek.premium`)
- [x] 4. Mail: composer/editor loaded only when used (Codex Luna): mail chunk 455 KB → 11 KB
- [x] 5. No 300 ms Suspense hold-back once code is downloaded (`lib/preloadable.tsx`); no landing download when signed in
- [x] 6. Loading screens: boot placeholder, diary and grades skeletons, palette and dialog states
- [x] 7. Re-measured after step 6: same timings

## After steps 1-5 (same settings)
| page | cold | depth | warm (baseline warm ≈ 500, grades 500) |
|---|---|---|---|
| / | 957 → 701 | 2 → 1 | 164 |
| /diary | 886 → 615 | 2 → 1 | 135 |
| /grades | 1603 → 1275 (974 once the subscription is known) | 4 → 3 (2) | 137 |
| /tests | 851 → 679 | 2 → 1 | 126 |
| /attendance | 1151 → 937 | 3 → 2 | 108 |
| /mail | 1182 → 892 | 3 → 2 | 120 |
| /news | 839 → 591 | 2 → 1 | 103 |

The calls left in a row are real dependencies (journal list before reports, periods before attendance, ids before mail).
Cold "extra" is mostly downloading files at 40 ms each, which the service worker removes after the first visit.

## Second round, branch `perf/phone`
`CPU=4 node scripts/bench.mjs` slows the processor like a cheap phone. Medians of 5 runs.

- Grades on a new device: `/user` already says whether the subscription is active, so reports no longer wait for a
  probe. Cold 1249 → 907 ms (CPU=4: 1561 → 1260), depth 3 → 2. Other pages unchanged.
- Tried and dropped: merging the ~40 files a start loads into two (`codeSplitting` groups). 20 KB less gzipped, but
  slower everywhere: warm 60–80 ms, cold 30–60 ms. Leave the chunks as Vite makes them.
- At CPU=4 switching pages takes under 30 ms and scrolling holds 60 fps (mock data, headless Chromium).

## Small round, branch `polish/small-speed`
- The service worker's install no longer bypasses the HTTP cache (`cache: "reload"`), so a first visit stops
  downloading the just-loaded files a second time: 1123 → 711 KB gzipped under `/assets/` (103 files, each once now;
  measured with ETag + `max-age=0` as Pages serves them). Page timings unaffected.
