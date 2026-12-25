# Contributing to Noteklase

Thanks for your interest in contributing!

## Workflow

`master` is protected and accepts changes via **Pull Requests** only.

1. Fork the repository and create a feature or fix branch from `master`.
2. Make focused, well-scoped commits.
3. Verify the build passes before opening a PR:
   ```bash
   cd web
   npm ci
   npm run build:all
   ```
4. Open a Pull Request against `master` describing what changed and how you tested it.

## Local Development

- **Mock mode (no E-klase account needed):**
  ```bash
  cd web
  npm run dev:mock
  ```
  Supports both student (`/?mock=student`) and parent (`/?mock=parent`) demo accounts.
- **Standalone Node.js server (no Cloudflare Workers needed):**
  ```bash
  cd web
  npm run build:all
  npm start
  ```
- **Frontend architecture & UI conventions:** See [web/FRONTEND.md](web/FRONTEND.md).
- **E-klase API reference:** See [docs/API.md](docs/API.md).

## Guidelines

- Keep user-facing UI copy in natural, concise Latvian.
- Never commit real personal data, E-klase API response samples (`explore/samples/`), `.env`, `.dev.vars`, or credentials.
- Do not test destructive/external write flows (such as parent absence applications) against real school accounts.
