# Noteklase

An unofficial, fast, customizable web client for Latvia's [E-klase](https://www.e-klase.lv) school platform.

> **Disclaimer:** Noteklase is an independent, unofficial open-source project and is not affiliated with, endorsed by, or connected to E-klase or SIA "Izglītības sistēmas".

## Highlights

- **Fast by default** — IndexedDB query persistence, service worker asset caching, route/data preloading, and instant page switches on desktop and mobile.
- **Customizable Today board** — drag-and-drop blocks (current/next lesson, homework, grades, upcoming tests, notices, notes, to-do lists, countdown, focus timer) with presets.
- **Diary, Grades, Tests & Attendance** — weekly timetable, weighted & plain averages, "what grade do I need?" calculator, fallback calculations for free accounts (without *Ģimenes komplekts*), and parent absence applications.
- **Mail & in-app file viewer** — read and compose messages with attachments; view PDFs, Word (`.docx`), images, audio/video, and plain text in-app with zoom/pan.
- **Calendar export & subscriptions** — export `.ics` files, open prefilled Google/Outlook events, or enable live calendar feeds for Google Calendar, Outlook, and Apple Calendar.
- **Parent & multi-account support** — switch between children with one tap; per-account local storage isolation on shared devices.
- **Themes, shortcuts & PWA** — light/dark and custom shareable themes, custom subject colors/icons, configurable keyboard shortcuts, command palette (`Ctrl/Cmd+K`), installable PWA, and optional Telegram Mini App support.

## Privacy & Security

- **Your password is never stored or logged.** During login, the backend runs the standard E-klase OIDC Authorization Code + PKCE flow directly against `https://auth.e-klase.lv` over TLS and discards your password immediately.
- **HttpOnly session cookies.** Access and refresh tokens are stored only in `HttpOnly` cookies scoped to `/api` (`SameSite=Strict` in browsers; `SameSite=None; Partitioned` inside Telegram Web). They are never readable by page JavaScript or saved in `localStorage`/IndexedDB.
- **Strict write allowlist.** The proxy at `/api/ek/*` forwards reads and a small explicit allowlist of writes (mail drafts/send/mark-read, attachment uploads, and parent absence applications), all guarded by `Origin` checks and idempotency keys.
- **Opt-in database storage.** On first login, Noteklase asks before storing anything in the server database. Users can individually enable or disable preferences sync (`prefs`), anonymous class averages sharing (`class_stats`), and calendar subscription feeds (`calendars`) — or disable all database storage completely — both at first login and anytime in **Profils → Datubāze un sinhronizācija** (including deleting previously stored server data).
- **Logout revokes tokens upstream.** Signing out revokes the refresh token via E-klase's end-session endpoint, clears cookies, and wipes the local IndexedDB cache.

See [SECURITY.md](SECURITY.md) for full details and vulnerability reporting.

---

## Running Locally / Self-Hosting (No Cloudflare Workers Required)

Noteklase includes a self-contained Node.js server (`web/server/`) that serves the built SPA and all `/api/*` endpoints using standard Web APIs and Node's built-in SQLite (`node:sqlite`, no native addons, no Wrangler or Cloudflare account needed).

### Option A: Node.js directly

Requires **Node.js 22.5+** for full database features (synced preferences, calendar subscriptions, shared class stats), or **Node.js 20+** for stateless proxy mode.

```bash
cd web
npm ci
npm run build:all

# Optional: configure secrets/options in web/.env (see web/.env.example)
cp .env.example .env

npm start
```

By default the server listens on `http://127.0.0.1:3000` and stores its SQLite database at `web/data/noteklase.sqlite` (migrations run automatically on startup).

To run without any database file (stateless proxy only):

```bash
DATABASE_PATH=off npm start
```

To expose on a server behind a TLS reverse proxy (Caddy, nginx, Traefik):

```bash
HOST=0.0.0.0 PORT=3000 TRUST_PROXY=1 PREFS_SECRET="$(openssl rand -hex 32)" npm start
```

### Option B: Docker / Docker Compose

```bash
# Set PREFS_SECRET (and any optional flags) in your shell or a root .env file
export PREFS_SECRET="$(openssl rand -hex 32)"
docker compose up -d --build
```

The container uses `node:22-alpine`, stores SQLite data in a persistent `/data` volume, and needs no Cloudflare tooling.

---

## Deploying to Cloudflare Pages (Workers + D1)

Noteklase also runs natively on Cloudflare Pages Functions (`web/functions/`) with D1:

1. Copy `web/wrangler.toml.example` to `web/wrangler.toml` (or update your existing `web/wrangler.toml`).
2. Create a D1 database and paste its `database_id` into `web/wrangler.toml`:
   ```bash
   cd web
   npx wrangler d1 create eklase-prefs
   npx wrangler d1 migrations apply eklase-prefs --remote
   ```
3. Configure secrets on your Pages project:
   ```bash
   npx wrangler pages secret put PREFS_SECRET     # any long random string (enables prefs sync & calendar feeds)
   npx wrangler pages secret put FILE_LINK_KEY    # optional: enables file downloads inside Telegram Mini App
   ```
4. Build and deploy manually:
   ```bash
   cd web
   npm run build
   npx wrangler pages deploy dist --project-name=eklase-web --branch=master
   ```

To deploy automatically without storing Cloudflare API credentials in GitHub, connect `fdiskl/eklase-client` to a Cloudflare Pages project named `eklase-web` using Cloudflare's Git integration. Set the root directory to `web`, the build command to `npm ci && npm run build`, the output directory to `dist`, and the production branch to `master`. Cloudflare will then build and deploy pushes to `master`; keep `dev` for pull requests and testing.

For local Cloudflare Pages emulation:

```bash
cd web
npm run dev
```

---

## Disabling the Landing Page

By default, signed-out visitors in a regular browser see the showcase landing page with the sign-in form embedded on the cover (Telegram Mini App users always go straight to the sign-in card).

Each signed-in user can also turn on **Profils › Pielāgošana › Tikai pieslēgšanās lapa** to skip the landing page on this device (their choice is saved with synced preferences, and the plain sign-in card links back to the landing page).

If you are self-hosting a private or minimal instance and want signed-out visitors to go **directly to the sign-in form** without downloading or rendering the landing page, you can disable it in either of two ways:

1. **At build time (works everywhere — Cloudflare Pages, Node server, Docker):**
   ```bash
   VITE_DISABLE_LANDING=1 npm run build
   ```
   On Cloudflare Pages, add `VITE_DISABLE_LANDING=1` under **Settings → Environment variables** for your build.

2. **At runtime (standalone Node.js server & Docker, no rebuild required):**
   ```bash
   DISABLE_LANDING=1 npm start
   ```
   Or in `docker-compose.yml` / `.env`:
   ```env
   DISABLE_LANDING=1
   ```

---

## Configuration Reference

### Build-time variables (`VITE_*`)

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_DISABLE_LANDING` | *(unset)* | Set to `1` or `true` to skip the landing page and show the plain sign-in card directly. |
| `VITE_TELEGRAM_BOT` | *(unset)* | Optional Telegram bot username (without `@`, e.g. `myeklasebot`) linked from the landing page. Hidden when unset. |
| `VITE_CONTACT_URL` | GitHub issues | Where the privacy policy and terms (`/privatums`, `/noteikumi`) send questions. Set it to your own contact page when you run a public instance. |
| `VITE_MOCK` | *(unset)* | Set to `1` to bundle the local mock API for offline UI development (`npm run dev:mock`). Never enable in production. |

### Runtime variables (Standalone Server & Cloudflare Pages)

| Variable | Default | Description |
| --- | --- | --- |
| `PREFS_SECRET` | *(unset)* | Long random secret used to derive & sign `ek_uid` cookies (HMAC-SHA256). Required for synced preferences (`/api/prefs`) and calendar subscriptions (`/api/calendar`). |
| `FILE_LINK_KEY` | *(unset)* | Long random secret for AES-GCM sealed 5-minute file download links (`/api/file`) used inside Telegram WebViews. |
| `TELEGRAM_BOT_TOKEN` | *(unset)* | Optional Telegram bot token for the `/api/telegram` webhook. |
| `TELEGRAM_WEBHOOK_SECRET` | *(unset)* | Secret verified against `X-Telegram-Bot-Api-Secret-Token` on `/api/telegram`. |
| `DEBUG_PROXY` | *(unset)* | Set to `1` to log proxied `/api/ek/*` requests and upstream error bodies (tokens are never logged). |

### Standalone Node.js Server only

| Variable | Default | Description |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Bind address (`0.0.0.0` inside Docker or on public servers). |
| `PORT` | `3000` | HTTP port. |
| `DATABASE_PATH` | `./data/noteklase.sqlite` | SQLite file path. Set to `off` to disable SQLite completely. |
| `DISABLE_LANDING` | *(unset)* | Set to `1` or `true` to disable the landing page at runtime without rebuilding. |
| `TELEGRAM_BOT` | *(unset)* | Runtime override for the Telegram bot link shown on the landing page. |
| `CONTACT_URL` | *(unset)* | Runtime override for `VITE_CONTACT_URL`. |
| `TRUST_PROXY` | *(unset)* | Set to `1` when behind an HTTPS reverse proxy so `X-Forwarded-Proto` / `X-Forwarded-Host` are honored for `Origin` checks and `Secure` cookies. |
| `DIST_DIR` | `./dist` | Path to the built frontend directory. |

---

## Demo / Mock Mode

You can explore or develop the UI without an E-klase account using built-in synthetic data:

```bash
cd web
npm ci
npm run dev:mock
```

Open `http://localhost:5199` (student view) or `http://localhost:5199/?mock=parent` (parent view with multiple children).

## Repository Structure

```text
.
├── web/                    # React 19 + TypeScript + Vite frontend & API backend
│   ├── src/                # Frontend application (features, UI, themes, mock data)
│   ├── functions/          # Portable API handlers (used by both Cloudflare Pages & Node server)
│   ├── server/             # Standalone Node.js HTTP server & node:sqlite adapter
│   ├── migrations/         # SQLite / D1 schema migrations
│   ├── sw/                 # Service worker template
│   └── FRONTEND.md         # Frontend architecture & design guide
├── docs/API.md             # Documented E-klase family API reference
├── eklase.py               # Minimal Python CLI/reference client for E-klase OIDC login
├── explore/                # Read-only API exploration scripts (samples are git-ignored)
├── Dockerfile              # Multi-stage standalone Node.js container image
└── docker-compose.yml      # Ready-to-run self-hosted Compose setup
```

## Contributing

Contributions are welcome via pull requests into `master`. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR.

## License

[MIT](LICENSE)
