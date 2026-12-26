# Security Policy

## How User Credentials Are Handled

- **Passwords:** Usernames and passwords submitted to `/api/login` are forwarded directly over HTTPS to `https://auth.e-klase.lv/connect/login` during the OIDC Authorization Code + PKCE exchange and are never stored in memory, databases, cookies, or logs.
- **Session tokens:** E-klase access (`ek_at`) and refresh (`ek_rt`) tokens are stored exclusively in `HttpOnly` cookies scoped to `/api` (`Secure` over HTTPS and in embedded Telegram sessions; `SameSite=Strict` in regular browsers, `SameSite=None; Partitioned` in Telegram Web).
- **Opt-in database storage:** Nothing is written to the server database (`prefs`, `class_stats`, or `calendars`) until the user explicitly chooses their preferences on first login. Anonymous class-average capture on `/api/ek/*` is gated server-side by the opt-in `x-share-stats: 1` header. Users can disable any or all database storage and delete their stored preferences and calendar feeds (`DELETE /api/prefs`, `DELETE /api/calendar`) at any time from **Profils → Datubāze un sinhronizācija**.
- **Preferences identity:** Cross-device settings and calendar subscriptions are keyed by an opaque HMAC-SHA256 digest (`ek_uid`, signed with `PREFS_SECRET`) derived from the E-klase `id_token` `sub` claim — never the user's name or password.
- **Write isolation:** The API proxy (`/api/ek/*`) enforces an explicit allowlist of write endpoints, `Origin` verification on all state-changing calls, upload size limits, and idempotency checks on irreversible actions (sending mail, submitting absence applications).
- **File viewing:** Rich HTML from E-klase is sanitized with DOMPurify. In-app file preview restricts opening blobs in a new tab to safe non-executable MIME types (excluding SVG/HTML).

## Self-Hosting Recommendations

- Always serve production instances over **HTTPS** (via Cloudflare Pages or a TLS reverse proxy with `TRUST_PROXY=1`).
- Generate high-entropy random values (at least 32 bytes, e.g. `openssl rand -hex 32`) for `PREFS_SECRET`, `FILE_LINK_KEY`, and `TELEGRAM_WEBHOOK_SECRET`.
- Leave `DEBUG_PROXY` unset in production.
- Never commit `.env`, `.dev.vars`, SQLite databases, or `explore/samples/` files.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately via GitHub's **Security → Advisories → Report a vulnerability** page on this repository, or contact the maintainer directly. Include reproduction steps and the affected endpoint/component so we can address it promptly.
