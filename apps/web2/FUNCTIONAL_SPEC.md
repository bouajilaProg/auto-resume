# AutoResume frontend functionality

Extracted from the current `apps/web` implementation on 2026-11-16.

This document records application behavior and integration contracts for a replacement frontend. It contains no presentation requirements. The existing implementation is the source of truth for the observations below; limitations are recorded separately from capabilities. This folder currently contains this specification only.

## 1. Purpose and terminology

The application maintains structured resume data, creates independently configured versions of that data, produces PDFs, and optionally synchronizes documents with an account.

- **Resume document:** one independently stored resume, including its source content, configurations, active configuration, ordering metadata, and server revision.
- **Source content:** the complete personal information and all section entries belonging to a resume.
- **Version / configuration:** a named selection and ordering of entries from the source content. Versions share the source data rather than storing independent copies of each entry.
- **Assembled resume:** source content filtered and ordered using one configuration; this is the input to PDF generation.
- **Guest:** a person working with browser-local documents without an authenticated account.
- **Pending write / outbox:** a durable account-scoped operation waiting for the server to acknowledge it.

## 2. Startup and navigation behavior

1. Resolve the authentication session before choosing the document repository.
2. Use the authenticated user's repository when a session exists; otherwise use the guest repository.
3. Load the repository and expose initialization progress until loading completes.
4. Automatically create a default guest resume when the guest repository is empty.
5. An empty account repository remains empty until the user creates a document or explicitly imports browser documents.
6. Resolve the active document from the stored active ID, falling back to the first available document.
7. Changing the active document updates the repository's active ID and writes `resumeId` to the current URL using history replacement.
8. The current entry paths are `/resumes` for document management and `/main` for authoring. `/` redirects to `/main`; `/sections/*` redirects to `/main`.
9. Unknown paths support returning to authoring. Unexpected route failures expose an error and a retry operation.

The `resumeId` query value is written on selection, but current startup selection comes from repository state; no query-to-repository restoration is implemented.

## 3. Resume documents

### Available operations

- Enumerate resumes with their ID, name, description, and `lastUpdate` value.
- Search the available resumes.
- Sort the current document collection by name, description, or last-update value.
- Activate an existing resume for editing and generation.
- Create a resume from the shared defaults with a generated UUID, supplied name, optional description, one default configuration, and initial revision `1`.
- Creation appends an `orderIndex` based on the current document count and activates the new document.
- Duplicate a resume's source content and all configurations into a new document with a new UUID. Preserve the source's active configuration ID. The default duplicated name is `Copy of <source title>`.
- Delete a resume after confirmation. Remove it from local documents immediately and queue the server deletion for an account.
- When the active document is unavailable, fall back to another existing document or an empty state.

Repository order is `orderIndex`, then document ID. Searching and sorting do not rewrite this stored ordering. The current document-management implementation does not provide pagination or a user operation for reordering documents.

### Document contract

```ts
interface ResumeDocument {
  id: string;
  title: string;
  content: Resume;
  configs: ResumeConfig[];
  activeConfigId?: string | null;
  orderIndex: number;
  revision: number;
}
```

Server responses additionally contain ownership and persistence metadata. `title` is separate from `content.name`; source-content updates currently copy `content.name` into `title`.

## 4. Source data and field rules

Shared schemas are exported by `@autoresume/domain` and `bouajila-resume-generator/types`. These schemas, not independently copied frontend types, define the contracts.

### Resume metadata

- `name`: nonempty text for compilation.
- `description`: nonempty text for compilation.
- `lastUpdate`: nonempty text for compilation.
- `personalInfo`: optional structured personal information.
- `sections`: optional array of typed sections.

The default resume has the name `My Resume`, description `New Resume`, a locale-formatted current date, empty personal-information text, no contacts, and empty supported sections.

### Personal information

| Field | Contract |
| --- | --- |
| `name` | Required, nonempty text when saving personal information or compiling. |
| `location` | Required, nonempty text when saving personal information or compiling. |
| `description` | Text; an empty string is allowed. |
| `contact` | Optional array of contacts. |

Each contact has an integer `id`, a `type`, and a nonempty `value`. Types are `Email`, `Phone`, `Website`, `GitHub`, and `LinkedIn`.

- Email values must pass email validation.
- Phone values must not contain letters; the schema does not require a particular national format or enforce digit counts.
- Website values must pass URL validation after normalization.
- GitHub and LinkedIn values are nonempty text; their schemas do not enforce a particular URL or handle format.
- On personal-information save, trim text and contact values, omit contacts whose value is blank, and prefix website values with `https://` when they lack an HTTP(S) prefix.
- New contacts initially have type `Email`, an empty value, and a timestamp-based ID.
- Confirm contact deletion; deletion persists the updated personal information immediately and updates the comparison baseline.

### Supported sections

All section entries have integer IDs. Section identifiers must remain compatible with the generator and persisted configurations.

| Identifier | Entry fields | Required nonempty fields on section save / compilation |
| --- | --- | --- |
| `education` | `id`, `degreeType`, `degreeName`, `institution`, `startDate`, `endDate`, optional `summary`, `highlights`, `keySkills` | `degreeName`, `institution`, `startDate`, `endDate`; degree type must be `BS`, `MS`, or `PhD`. |
| `work_experience` | `id`, `jobTitle`, `company`, `location`, `startDate`, `endDate`, optional `summary`, `highlights`, `keywords` | `jobTitle`, `company`, `location`, `startDate`, `endDate`. |
| `project` | `id`, `title`, optional `summary`, `highlights`, `tools`, `projectLink` | `title`; a nonempty project link must pass the compiler's URL validation. |
| `certification` | `id`, `name`, `issuingOrganization`, `issueDate` | `name`, `issuingOrganization`, `issueDate`. |
| `extracurricular` | `id`, `activityName`, `startDate`, optional `endDate` | `activityName`, `startDate`. |
| `hobbies` | `id`, `name`, optional `description` | `name`. |
| `languages` | `id`, `name`, optional `proficiency` | `name`; any supplied proficiency must be one of the supported values. |
| `skills` | Optional arrays `languages`, `technologies`, `softSkills`; each entry has `id`, `type`, `name` | Skill `name`; type must be `LANG`, `TECH`, or `SOFT`. |

Supported language proficiency values are `Native`, `Fluent`, `Advanced`, `Intermediate`, and `Beginner`. The language editor repairs missing or unrecognized proficiency to `Intermediate`; resume assembly also applies that fallback.

Highlights in education, experience, and projects are edited as line-separated text and converted to arrays by splitting on newlines. Top-level string trimming does not recursively trim or remove every blank highlight.

Date fields are text. Their schemas require the applicable fields to be nonempty but do not universally enforce a date format or chronological ordering. `checkDate` recognizes `YYYY` or `MM-YYYY`, but it is not a universal save-time validation rule.

### Draft versus compile validation

Browser documents and account writes accept unfinished text through `ResumeDraftSchema`. It relaxes string validation while retaining the typed structure and enum constraints. Its generated strings have a 20,000-character maximum and arrays have a 500-entry maximum.

Section saves use their section schemas. Compilation validates the complete assembled resume using the generator schema. A stored draft is therefore not necessarily compilable.

The project editor deliberately permits arbitrary optional project-link text in its local schema. It prefixes nonempty links lacking HTTP(S) before save, but final URL validity is still checked at compilation.

## 5. Editing source sections

- Load each section's working data once when editing begins, after repository initialization.
- Keep an initial comparison snapshot to determine whether working values have changed.
- Do not overwrite in-progress working values merely because the repository publishes another state.
- Retain a visited section's working state when returning to it within the same document's editing session.
- Reset section editing when switching to a different active document.
- Add entries using the shared section defaults. List-section IDs are one greater than the current maximum, or `1` for an empty section.
- Change fields without mutating the existing entry objects.
- Clear the affected field's previous validation message when the user edits it.
- Confirm saves when the section has changes. Save validates the working section and either reports errors or persists it and returns to resume authoring.
- Exiting a section without saving does not itself persist its working changes.
- Confirm entry deletion. Deletion immediately persists the remaining section entries and updates the initial comparison snapshot; it is not deferred until the next save.

### Empty-entry filtering

Adding a list entry and saving a list section first discard entries that fail these retention predicates:

| Section | Keep the entry when… |
| --- | --- |
| Education | Institution or degree name contains non-whitespace text. |
| Work experience | Job title or company contains non-whitespace text. |
| Projects | Title contains non-whitespace text. |
| Certifications | Name or issuing organization contains non-whitespace text. |
| Extracurricular activities | Activity name or start date contains non-whitespace text. |
| Languages | Language name contains non-whitespace text. |
| Hobbies | Hobby name contains non-whitespace text. |

Retained incomplete entries still need to pass schema validation. Other populated fields do not override these retention predicates.

### Skills

- Add, rename, and delete skills independently within the three categories.
- Trim new skill names and reject an attempted addition with a whitespace-only name before calling the add operation; addition is also available through Enter.
- When an edited skill name is blank on leaving that edit, request the same confirmed removal operation used for explicit deletion.
- Assign IDs within each category using current maximum plus one.
- Derive `LANG`, `TECH`, or `SOFT` from the category receiving the new skill.
- Confirm deletion and persist the resulting skills object immediately.
- Validate all skills on section save; expose validation messages and preserve invalid working values for correction.

## 6. Versions and output selection

Each configuration contains:

- `id`, `name`, optional `description`, optional `lastUpdate`.
- `sectionOrder`: ordered section identifiers.
- `selectedItems`: selected contact IDs, selected IDs for each list section, and separate selected skill IDs for each category.
- Optional `itemOrder`: ordered IDs for contacts, list sections, and the three skill categories.

### Configuration operations

- Resolve configurations per document; use the shared default if none are available.
- Normalize older configurations by filling missing supported sections, selection collections, and ordering collections.
- Select the active configuration for the current document.
- Create a configuration with a generated UUID and a trimmed, nonempty user-supplied name. Use default selection/order values, generated descriptive metadata, and the current date; activate it immediately and mark configuration changes pending.
- Duplicate the active configuration, retain its selections and ordering, assign a new UUID, append `-copy` to its name, update its date, activate it, and mark changes pending.
- Rename a configuration using trimmed nonempty text. Enter commits the rename; Escape cancels the rename operation.
- Confirm configuration deletion. Prevent deleting the final configuration. If deleting the active configuration, activate the first remaining one. Persist the resulting configurations.
- Toggle inclusion of one contact, section entry, or skill without deleting source data.
- Select or deselect all entries in a section or skill category.
- Add newly selected IDs to their output ordering; remove deselected IDs from that ordering.
- Reorder sections or selected entries by adjacent positions. Reject out-of-range moves.
- Track configuration changes separately from section working changes and repository synchronization.
- Save configurations locally and request account synchronization. Update the active configuration's date. Keep the change state pending when synchronization fails or further edits happen during the save.
- Discard configuration changes by reloading the last locally persisted configurations and active selection. This does not undo source-section saves or immediately persisted deletions.
- Support Ctrl/Cmd+S to save pending configuration changes.

Default section order: education, work experience, projects, skills, certifications, extracurricular activities, languages, hobbies. The default configuration selects no contacts or entries.

### Assembly rules

1. Retain resume metadata.
2. Include personal information when present, filtering and ordering only its contacts by the configuration. Contact selection does not remove the person's name, location, or description from the assembled object.
3. Visit existing source sections in configured section order.
4. For list sections, include only selected IDs, ordered by `itemOrder`. Selected entries absent from `itemOrder` follow entries with explicit positions, retaining their relative source order.
5. Filter and order each skill category independently.
6. Normalize language proficiency as described above.
7. Missing source sections are skipped. Existing sections may remain in the assembled object with empty bodies; generator behavior determines whether they produce PDF content.

Source edits affect all versions that reference the edited entries. Changing one version's selections or ordering does not delete or mutate the source entries or change another version's configuration.

## 7. JSON import and export

### Export

Export the complete source personal information and sections, rather than only the active configuration's selected entries. Produce a JSON file with this envelope:

```json
{
  "$schema": "https://auto-resume.bouajilaprog.com/resume-export-schema.json",
  "version": 1,
  "exportedAt": "<ISO timestamp>",
  "source": { "name": "<resume name>", "description": "<resume description>" },
  "data": { "personalInfo": {}, "sections": [] }
}
```

The filename is the resume name with whitespace replaced by underscores and `.json` appended. Configurations, account credentials, ownership metadata, and revisions are not part of this export.

### Import

- Read a user-selected JSON file.
- When the parsed object has a truthy `version`, read its `data`; otherwise treat the parsed object itself as the payload.
- Replace the current resume's personal information and sections when supplied, preserving the corresponding existing data when absent.
- Preserve the current resume's metadata and configurations; the envelope's `source` name and description are not used to rename it.
- Reconstruct incoming sections from their `type` and `body`.
- Validate the resulting complete source document using `ResumeDraftSchema` before persisting it.
- On failure, report the parse or validation problem and leave the existing source data unchanged.
- Permit retrying the same file selection after an attempt.

This path updates the active document; it does not create a separate document or remap configuration entry IDs to imported entries.

## 8. Authentication and account capabilities

- Continue using guest documents without registering.
- Register with username, password, and password confirmation.
- Frontend registration validation requires a username of at least three characters, a password of at least eight characters, and matching confirmation.
- Registration derives an internal email from the lowercased username; a real email address is not required by this flow.
- The backend further normalizes usernames and enforces its accepted character and length rules. Server errors, including unavailable usernames, must be handled.
- Sign in with username and password, or through a registered passkey.
- Refresh session state after successful registration, sign-in, and sign-out.
- For an authenticated account, register an additional passkey with a supplied name or the fallback `My Passkey`.
- Handle passkey failures or cancellation and expose registration success.
- Expose the current account identity and synchronization state.
- Sign-out returns to guest repository behavior; it must not reuse the signed-out account's documents as guest data.
- Track authentication requests in progress and make failures available to the user.

The existing frontend does not provide password reset/change, account deletion, or listing/removing existing passkeys. Its current sign-out catch path logs a failure rather than reporting it to the user.

## 9. Local storage and account isolation

Repository namespaces are:

- Guest: `auto-resume:v2:guest:`.
- Account: `auto-resume:v2:account:<userId>:`.

Each namespace contains `repository`, whose value holds `documents`, `pending`, and `activeId`. It also stores `resumeConfigsById` and `activeConfigByResumeId` as derived configuration snapshots.

- Guest changes persist to browser storage without server writes.
- Account changes persist locally before their remote write is acknowledged.
- Malformed repository JSON is left available for explicit recovery; loading it returns an empty repository rather than deleting the stored value.
- Authentication changes dispose of the previous repository, cancel its requests, stop its retries, clear account query data, and clear PDF memory caches.
- On account disposal, remove synchronized account snapshots and derived configuration keys. Retain only the account's pending non-delete document copies, together with pending operations, for recovery by that same account.
- Pending deletion operations can survive disposal without retaining the deleted document as a normal visible document.
- Keep guest, previous-account, and current-account records separate.

## 10. Account synchronization

### Loading and writing

- Load account documents from the server, then overlay pending local writes. A pending local deletion suppresses that server document; a pending local update retains its locally edited copy and original base revision.
- Process writes serially, with one flush in progress at a time.
- Schedule normal writes after approximately 600 ms of inactivity.
- Use `POST` for creates, `PUT` with the base revision for updates, and `DELETE` for removals.
- Flush on returning online and provide an explicit retry operation.
- Treat deletion of an already absent server document as successful.
- Retain failed writes across reloads.
- Retry network failures, HTTP 429, and server errors after approximately 10 seconds. Retain other failed writes but do not automatically retry them in a tight loop.
- Use a token per pending write to distinguish the acknowledged operation from edits made while its request was in flight.
- If further edits happened during a save, preserve them and advance their base revision from the acknowledgement.
- If a retried create returns an existing record that does not match the latest local content, queue an update against that returned record rather than discarding the local edits.

### Synchronization states

`syncState` is one of:

- `synced`: no pending account operations.
- `saving`: operations pending acknowledgement.
- `offline`: guest operation or connectivity/retry condition.
- `conflict`: at least one operation encountered a revision conflict.
- `error`: a retained write needs attention after a non-retryable response.

### Conflicts

- HTTP 409 marks the operation as conflicted and stops repeated automatic overwrite attempts for it.
- Preserve the local document while the conflict is unresolved.
- The recovery action removes the conflicted operation, creates a new document named `<title> (recovered copy)` for non-delete changes, and reloads the server's version of the original.
- Recovery from a conflicted deletion reloads the server copy without making a duplicate of the deleted local record.

### Explicit browser-data imports

Authenticated users can explicitly import guest documents or recover older shared browser keys.

- Guest import reads the guest repository's documents.
- Legacy recovery reads `resumeDataById` and `resumeConfigsById`; ownership cannot be inferred and must be confirmed by the user.
- Send documents through the import endpoint with a UUID `batchId`.
- Persist that batch token per account and import source until completion, so a lost response can be retried without duplicating the import.
- On success, reload account documents and remove the saved batch token.
- Preserve browser originals when import fails. No automatic guest or legacy import occurs on sign-in.

## 11. PDF generation and downloads

### Input and validation

- Generate from the assembled active version.
- Normalize website and project-link text before compilation: trim values and add `https://` when an HTTP(S) prefix is missing; omit empty normalized optional project links.
- Validate against the generator's resume schema.
- Expose field-specific validation errors and support retrying generation.

### Local generation

Normal previews, including authenticated previews, use the browser Typst WASM worker. They do not call the server compile API.

- Initialize the worker lazily with the cached compiler, bundled font, and template files.
- Correlate worker requests using generated IDs and serialize compilation jobs within the worker.
- Create Typst source using the shared browser-safe `ResumeBuilder`.
- Reject outstanding requests when the worker fails; permit a subsequent worker initialization attempt.
- Keep the latest generation result associated with the requested content and retry attempt. Ignore results from abandoned requests and revoke obsolete object URLs.
- Authoring preview generation uses an approximately 800 ms delay to reduce compilation during rapid changes.

### Browser PDF cache

- Canonically serialize objects by sorting object keys while retaining array order.
- Use SHA-256 of normalized resume JSON, scoped by account ID or guest, for the in-memory PDF cache.
- Reuse an in-flight promise for an identical request.
- Bound cached PDFs to 20 entries and 20 MiB total.
- Prevent a compilation started before cache clearing from repopulating the new session's cache.
- Clear memory caches on account changes and remove obsolete shared persistent PDF caches.
- Explicit server-storage requests bypass the normal preview-memory shortcut.

### Download and account storage

- Guests download locally generated PDFs.
- For accounts, attempt to flush pending resume changes before requesting server PDF storage.
- Send assembled content to `/api/compile` with the account, document, and configuration headers when saving to the account.
- Treat PDF generation and account storage as separate outcomes. A PDF can be available even when storage failed.
- Report storage failure or offline storage deferral, while preserving the ability to download the locally available PDF.
- Authoring downloads use `<resume.name>.pdf` with `resume` as the fallback.
- The download/share capability uses the active configuration name, then resume name, then `resume`; replace filename-unsafe characters there.
- Where file sharing is supported, attempt to share a PDF file. Treat a user-cancelled share as cancellation. Fall back to browser download when sharing is unavailable or fails.
- Manage temporary object URLs and release them after use.
- Prevent duplicate download requests while one is being processed and prevent attempting a download when no valid PDF is available.

The current smaller-device capability set supports selecting existing resumes, reading each document's active version, previewing, retrying generation, downloading/sharing, authentication, and synchronization recovery. Full source/configuration editing is currently available through the authoring capability set. These are observations of current feature availability, not requirements about how a replacement frontend must divide those capabilities.

## 12. Offline preparation

- Require an initial successful preparation over HTTPS or localhost for offline generation.
- Register `/sw.js` without a stale update cache; request an update when a registration already exists and connectivity is available.
- Initialize the PDF worker and prepare versioned offline resources.
- Cache application entry responses and their referenced assets. Production builds additionally include all generated application chunks in the service-worker asset list.
- Repeat preparation when connectivity returns.
- Distinguish preparation in progress, ready for offline PDF generation, and requiring a connection to finish preparation.
- The service worker caches static/compiler/template/font resources and application navigation responses. It does not cache API requests, authentication responses, account data, or PDF API responses.
- Offline editing uses browser persistence. Account synchronization resumes when connectivity returns.

## 13. Backend integration contracts

Use the existing same-origin API and authentication session. `x-account-id` is an additional account-consistency guard, not a replacement for authentication.

| Operation | Request | Expected successful response |
| --- | --- | --- |
| Load account documents | `GET /api/resumes` | `{ resumes: ResumeDocument[] }` |
| Create document | `POST /api/resumes` with document ID, title, content, configurations, optional active configuration and ordering metadata | `{ resume: ... }`; normally 201, or an existing same-owner document on an idempotent retry. |
| Read document | `GET /api/resumes/:id` | `{ resume: ... }` |
| Update document | `PUT /api/resumes/:id` with changed document fields and required base `revision` | `{ resume: ... }`; unchanged content can retain its revision. |
| Delete document | `DELETE /api/resumes/:id` | `{ success: true }` |
| Import browser documents | `POST /api/resumes/sync` with `{ action: "import", batchId, resumes }` | `{ resumes: ... }` |
| Compile and optionally store PDF | `POST /api/compile` with assembled resume JSON | PDF bytes; inspect `Content-Type` and `X-PDF-Stored`. |
| Retrieve stored PDF | `GET /api/resumes/:id/pdf`, optional `configId` query | PDF bytes, or 404 when unavailable. The current download flow compiles/stores rather than using this endpoint directly. |

Compile headers for account storage: `x-save-pdf: true`, `x-account-id`, `x-resume-id`, and `x-config-id` (default `default` when omitted). `X-PDF-Stored` distinguishes successful storage from a generated-but-not-stored result.

The compile API also returns `ETag`, `X-Content-Hash`, and `X-PDF-Cache`. Backend SHA-256 reuse includes normalized rendering data and a renderer fingerprint. The existing frontend does not implement a conditional request or a hash-only compile request.

Account request reads use owner-specific query keys and no automatic query retries. Successful mutations invalidate that owner's account queries; durable write scheduling and retries belong to the repository.

Account-write validation limits titles to 1–200 trimmed characters, configuration collections to 1–100 uniquely identified configurations, document IDs to 1–100 letters/numbers/underscores/hyphens, and `orderIndex` to an integer from 0 to 100,000. A supplied active configuration must exist. Updates require a positive integer revision. Browser imports require a UUID batch token and 1–100 documents. JSON body reading is bounded to 2 MiB.

Handle HTTP 401 (session/account mismatch), 404 (missing resource), 409 (revision conflict or unavailable ID), 413 (oversized request), 422 (validation), 429 (retry later), and server failures. Generic error responses have an `error` string; compilation validation can additionally return `details: [{ field, message }]`. Prefer those detailed messages when present; handle non-JSON error responses without failing to report the error.

Authentication is provided by the existing Better Auth client with username and passkey support under `/api/auth/*`.

Health endpoints exist on the backend and a static frontend marker exists at `/health.json`. The current frontend does not fetch or manage service-health results; this specification does not imply a new health-monitoring feature.

## 14. Important current limitations

- Source-section saves and deletions are not reverted by discarding version-configuration changes.
- Confirmed list-entry deletion persists the remaining current working entries, including any other edits already made in that section.
- A source JSON import can leave existing version selections referring to IDs absent from the imported data.
- The `resumeId` URL value is not currently an initialization input.
- Changing the active document resets the configuration dirty flag and remounts its section-editing session; there is no general navigation or browser-exit guard for unsaved work.
- The active-configuration selection is maintained locally; configuration saving/deletion is the path that writes configuration state into the document repository.
- The current authoring route does not offer an independent operation to rename an entire resume document; version renaming is a separate capability.
- Expired-session failures in the document repository are currently represented as retained write errors or load failures, not a dedicated session-expired recovery state.
- Read errors in account transport become thrown errors; repository load failures currently fall back to its offline state.
- PDF browser hashes include the normalized resume's metadata; backend rendering-cache hashes exclude metadata that does not affect PDF output.
- Generic route errors have a retry action, but not every operation has a dedicated user-facing failure state (for example, sign-out).

These limitations describe the extraction baseline. They are not requests to reproduce defects or instructions to add unrelated features.

## 15. Behavioral verification checklist

A replacement implementation can be checked without choosing a presentation:

- A first-time guest receives a persistent default resume; an empty account remains empty.
- Creating, activating, duplicating, and deleting documents preserve the correct ownership scope.
- Searching/sorting changes the returned document set/order without changing stored document order.
- Section save rejects retained invalid entries, preserves corrections in progress, and applies its empty-entry retention predicate.
- A confirmed deletion persists immediately; leaving a section without saving does not persist unrelated working changes by itself.
- Multiple configurations can share source entries while selecting and ordering them independently.
- The last configuration cannot be deleted, and deleting the active configuration selects a valid remaining one.
- Assembled output contains only selected entries in the configured ordering.
- Export includes complete source data; import validates before replacing source data and leaves configurations intact.
- Guest, account A, and account B data remain isolated, including cached PDFs and pending requests.
- Pending account writes survive reloads and retain edits made during an in-flight save.
- Conflicts preserve local work and recovery creates a separate copy rather than repeatedly overwriting the original.
- Repeated browser imports with the same batch token do not duplicate account documents.
- Preview generation works offline after preparation and uses the active configuration.
- Account-storage failures do not prevent downloading an already available PDF.
- Returning online retries pending synchronization and offline preparation.
- Successful authentication changes rebuild repository scope; logout clears synchronized private snapshots while retaining owner-scoped pending recovery data.

## 16. Logic source map

Paths are relative to the repository root and are provenance references, not requirements for the replacement's implementation structure.

| Behavior | Existing sources |
| --- | --- |
| Repository lifecycle and document operations | `apps/web/hooks/useResumeSectionData.ts` |
| Durable operations, retries and conflict recovery | `apps/web/utils/resumeRepository.ts` |
| Version operations and change tracking | `apps/web/hooks/useResumeEditor.ts` |
| Selection and assembly | `apps/web/utils/assembleResume.ts` |
| Section working-state rules | `apps/web/hooks/ResumeSections/useGenericListSection.ts`, `usePersonalInfo.ts`, `useSkills.ts`, and section-specific hooks in that directory |
| Schemas, configuration and defaults | `packages/domain/types/resumeTypes/*`, `packages/generator/types/*` |
| URL normalization | `packages/domain/normalizeResume.ts` |
| PDF requests, hashing and memory cache | `apps/web/utils/resumePdf.ts` |
| PDF request lifecycle | `apps/web/hooks/useResumePdf.ts` |
| Local compiler coordination | `apps/web/utils/offlinePdf.ts`, `apps/web/workers/pdf-worker.ts` |
| Compile-error interpretation | `apps/web/utils/compileErrors.ts` |
| Account transport | `apps/web/lib/api.ts`, `apps/web/lib/auth-client.ts` |
| Import/export handlers | `apps/web/app/main/page.tsx` |
| Routes and repository integration | `apps/web/src/main.tsx` |
| Offline asset preparation and caching | `scripts/prepare-offline.mjs`, `scripts/service-worker.js`, `apps/web/vite.config.ts` |
| Backend contracts | `apps/api/routes/*`, `apps/api/lib/resume-validation.ts` |
| Existing behavior regression coverage | `tests/backend.test.ts`, `tests/cache.test.ts`, `tests/offline.test.mjs`, `tests/application.test.ts` |
