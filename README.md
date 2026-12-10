# AutoResume

AutoResume is a resume library, desktop editor, and installable web app. Preview and download resumes on desktop and mobile. The previous functionality specification is kept in [`apps/web2/FUNCTIONAL_SPEC.md`](apps/web2/FUNCTIONAL_SPEC.md) as a reference.

## Workspace

| Package | Purpose |
| --- | --- |
| `apps/web2` | React/Vite frontend, Atlassian Design System, IndexedDB guest mode, and the PDF viewer |
| `apps/api` | Effect HTTP server, Better Auth, SQLite/Drizzle, PDF storage, and health probes |
| `packages/generator` | Local `bouajila-resume-generator`, Typst templates, browser-safe builder, schemas, and generator documentation |
| `packages/domain` | Shared schemas, configuration, defaults, normalization, and durable resume repository |

Applications use `bouajila-resume-generator@workspace:*`. No published npm generator is resolved. The durable repository was retained in `packages/domain/resumeRepository.ts` with its existing isolation, pending-write, and conflict-recovery tests.

## Development and production

Use Node.js 24+ and pnpm 9.15.0 for local development with Portless. The API itself supports Node.js 22.18+. Install the Typst CLI for server PDF generation.

```sh
pnpm install
cp .env.example .env
# Set BETTER_AUTH_SECRET to a randomly generated secret in .env.
pnpm dev
```

The development app and its API are available at `https://autoresume.localhost` through the pinned Portless dev dependency. Portless assigns the web app a free port and adds a branch prefix in linked worktrees. Its first run may request `sudo` to start the HTTPS proxy and trust its local certificate authority; see the [Portless setup documentation](https://portless.sh). Check liveness at `https://autoresume.localhost/api/health/live`.

While running through Portless, development authentication and passkeys use its public URL and hostname automatically. Otherwise, configure `BETTER_AUTH_URL` and `PASSKEY_RP_ID` for your authentication client. The web process proxies `/api/*` to the API on a private local port.

Use `pnpm dev:direct` to migrate and run without Portless at `http://localhost:16001`, or set `PORT` for another port. Development Docker uses this command. `PORTLESS=0 pnpm dev` also bypasses the proxy.

Relative database and storage paths resolve from the workspace root. Existing `data/app.db` and `data/resumes` remain supported. Migrations run before development starts; importing the database never migrates it.

```sh
pnpm build
pnpm db:migrate
pnpm start
```

The production server serves the built PWA and API on port 16000 by default. Set `AUTORESUME_API_ONLY=1` to serve only the API. Back up the database and PDF directory before deployment. Existing migrations, account ownership checks, request validation, and PDF storage contracts are preserved. The existing Inter font and license now live in `apps/api/assets`; Docker installs that font for server rendering.

## Library and offline use

- `/resumes` lists your resumes with first-page thumbnails. Open a resume to scroll its PDF, follow website links, or download it. On desktop, cards open the editor with the live PDF in the center. **Download PDF** saves the same PDF you see. Click editable PDF text to open its Details panel, or double-click to focus its field there. Rename a resume from its library menu or by clicking its editor title. Use **Save** to flush changes and the outline handles to reorder sections and entries. New entries start as drafts. Selecting an entry opens its Details panel, where you can resolve field errors and choose whether to include it in the PDF. Switch entries off to exclude them from the PDF. The desktop editor is under `/resumes/:id/edit`; on a small viewport, that link opens the preview.
- Continue as guest to keep resumes and feature flags in this browser’s IndexedDB. For cross-device access, sign in with a Better Auth account and optionally import your guest resumes from Settings.
- Install the app with your browser’s install command. The production build prepares the app and local Typst renderer during the first online visit. Signed-in users can choose **Make available offline** on a preview. This stores that version on the current device and requires an unexpired locally remembered session to reopen offline.
- `pnpm build:shared` builds the domain and generator packages before frontend development.

## Invitations and example data

Set a private `INVITE_SECRET` of at least 32 characters in `.env` to enable public signup. Run `pnpm invite person@example.com` and send the resulting token to that person. It works for that email until the next quarter-hour in `INVITE_TIME_ZONE` (default `Africa/Tunis`). At 13:19 the slot is hour 13, quarter 2. Existing users can sign in with their email, username, or passkey.

After migrating, run `pnpm db:seed` with `SEED_EMAIL` and `SEED_PASSWORD` supplied in the process environment. It creates the account through Better Auth if needed, and inserts the examples under that account. Existing credentials and edits are preserved on rerun. Set `SEED_RESUME_FILE` to a workspace-relative or absolute path to a resume JSON file to import that resume into an existing account instead. The editor uses the Classic theme, with serif type and blue section rules. New resumes default to A4.

## Generator packaging and publishing

```sh
pnpm generator:pack
# Creates artifacts/bouajila-resume-generator-1.4.0.tgz.
pnpm generator:publish
# Publishes using your npm authentication.
```

Publishing is optional. Public exports are the Node compiler (`bouajila-resume-generator`), browser-safe schemas (`/types`), and browser-safe `ResumeBuilder` (`/builder`). Types derive from Zod schemas. After changing generator source, fonts, or templates, rebuild and restart the API to refresh its renderer fingerprint.

## PDF storage and errors

The API hashes canonical normalized rendering data with SHA-256; object key order is ignored and section/item array order is retained. Non-rendered metadata such as `lastUpdate` does not invalidate a PDF. Cache keys include generator code, templates, Typst version, and installed fonts. Successful results persist under owner-scoped `data/compile-cache` directories; set `PDF_CACHE_PATH` to override this location.

Saved PDFs use SHA-256 filenames and reference-aware cleanup. `POST /api/compile` returns `X-Content-Hash`, `ETag`, `X-PDF-Cache`, and `X-PDF-Stored`. Errors retain `{ error: string, details?: { field, message }[] }` responses and their existing status codes. API responses include `X-Request-ID`. Typst compilation has a 30-second timeout.

## Health

- `GET /api/health/live`: backend liveness.
- `GET /api/health`: readiness for backend, database, Typst, generator assets, and writable storage.
- `GET /api/health/{backend|database|typst|generator|storage}`: individual probe results.

Readiness no longer requires frontend assets. It returns 200 when all remaining probes pass or 503 when degraded. Docker uses aggregate readiness for its health check.

## Verification

### Application design system

The web app uses official Atlaskit controls and icons. `AppProvider` in `apps/web2/src/main.tsx` initializes the ADS color, typography, spacing, shape, and motion themes. It follows the system color scheme; Settings also offers light and dark modes. `apps/web2/src/ui.tsx` composes application-specific property fields, action menus, and confirmation dialogs. Application layout uses semantic ADS CSS tokens in `style.css`; PDF.js and the Typst templates own document appearance independently.

The editor keeps a 56px toolbar, 240px outline, and 320px inspector, with narrower panels on small desktop viewports. Entry action menus support right-click, Shift+F10, and a visible menu button. Deleting an entry removes its references from every configuration and remains undoable. Programming languages and spoken languages have distinct labels.

Compatibility decisions: the selected top-level Atlaskit components declare React 19 support, but some transitive dependencies still declare older React peers. The newer `navigation-system` currently declares React 18 only, so the outline uses official `@atlaskit/menu` items (deprecated upstream) pending a compatible replacement. Resume dates remain text fields because the schema permits partial dates and “Present”; calendar selection would narrow existing data semantics. Atlassian Sans is used when installed locally, otherwise ADS typography tokens supply system fonts. No proprietary font is downloaded or redistributed.

### Commands

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm test:generator
pnpm build && pnpm test:application
```

`pnpm test` covers migrations, validation, durable repository isolation/recovery, PDF storage, and cache behavior. `pnpm test:application` exercises the production API with temporary databases and isolated HTTP cookie contexts: authentication, ownership, revisions, idempotent imports, PDF storage, logout, and absence of SPA routes. It does not launch a browser. Generator tests compile actual PDFs when Typst is installed.

## Docker

```sh
pnpm docker:build
pnpm docker:run
pnpm docker:logs
pnpm docker:stop
# Development web and API with hot reload on port 16001:
pnpm docker:dev
pnpm docker:dev:logs
pnpm docker:dev:stop
```

Set `BETTER_AUTH_SECRET` before running production compose. Its named volume preserves SQLite and PDFs. The production image installs only production dependencies and runs compiled migration, seed, and reconcile bundles before starting the API. The entrypoint migrates, optionally seeds when `SEED_PASSWORD` is supplied, and reconciles orphaned PDFs before starting. Run `pnpm db:reconcile` only while the application is stopped. Development compose bind-mounts the workspace and isolates Linux `node_modules` in volumes. Both images include Typst and the rendering fonts.
