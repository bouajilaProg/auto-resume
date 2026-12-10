# Agent Guidelines for AutoResume

Keep changes focused. The workspace runs the frontend, API, and shared packages.

## Workspace and stack

- `apps/web2`: React/Vite PWA, resume library, desktop editor, and PDF viewer. `FUNCTIONAL_SPEC.md` is retained as reference.
- `apps/api`: Effect HTTP server, Better Auth, SQLite + Drizzle, PDF storage.
- `packages/generator`: local `bouajila-resume-generator`, Typst compiler/templates and Vitest tests. Follow its AGENTS.md too.
- `packages/domain`: shared defaults, configuration, normalization, schemas, and durable resume repository.
- `drizzle`: existing migration ledger; `tests`: regression suites; `scripts`: workspace tooling.
- No chart dependency until a real feature needs it; use Recharts then.

## Commands

- `pnpm dev`: build shared packages, migrate, and run the web app and API through Portless at `https://autoresume.localhost` (Node.js 24+; worktrees receive a branch prefix).
- `pnpm dev:direct`: build shared packages, migrate, and run the web app and API on 16001 without Portless; also used by development Docker.
- `pnpm build`: build the frontend, API, and shared packages through Turborepo.
- `pnpm start`: production Effect server on 16000, serving the built web app and API. `AUTORESUME_API_ONLY=1` enables API-only mode.
- `pnpm build:shared`: build the generator and domain packages for development.
- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:generator`.
- `pnpm build && pnpm test:application`: production API authentication, ownership, revision, import, PDF storage, and logout regression.
- Always use temporary test databases. API integration tests use isolated HTTP clients, without Chromium.
- `pnpm invite person@example.com`: issue a signup token for the current quarter.
- `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:reconcile` (reconcile only while stopped).
- `pnpm generator:pack`: local tarball; `pnpm generator:publish`: publish to npm.
- `pnpm docker:build`, `pnpm docker:run`, `pnpm docker:stop`, `pnpm docker:logs`.
- `pnpm docker:dev`, `pnpm docker:dev:stop`, `pnpm docker:dev:logs` for the hot-reload container on 16001.

Update this file and README.md for new scripts or runners.

## Conventions

- TypeScript strict mode, 2 spaces, double quotes, semantic HTML and labeled controls.
- React/third-party imports before local imports; prefer type-only imports where possible.
- `@/` points to the API app root.
- Shared code imports `@autoresume/domain` or its exported subpaths.
- Zod is the schema source of truth. Derive generator types with `z.infer`; avoid handwritten duplicates and `any`.
- Client imports generator schemas through `/types` and builder through `/builder`; never import Node compiler code in browser bundles.
- Applications depend on the generator via `workspace:*`, never the npm registry version.
- The durable repository in `packages/domain/resumeRepository.ts` owns pending writes and conflict recovery.
- Preserve owner scopes, pending writes, conflict recovery, passkeys and guest offline behavior.
- No destructive git commands or commit amendments unless requested.

## PDF, health and API behavior

- When adding a section, update generator schema/builder and domain defaults/config.
- Restart backend after generator/font changes to refresh its renderer fingerprint.
- Preserve API response shapes and ownership checks. Validate request bodies and give field-level errors.
- Relative data paths resolve from workspace root. Imports must never migrate the database.
- SHA-256 keys include canonical rendering data and renderer fingerprint; owner scopes prevent cross-account cache reuse.
- Saved PDF content files may be referenced by multiple records: only unlink after checking remaining references.
- `/api/health` aggregates backend/database/Typst/generator/storage probes; `/api/health/live` is liveness. Frontend assets are not required.
- Legacy shared browser keys require explicit recovery and must never be auto-imported.
