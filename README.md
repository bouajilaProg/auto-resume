![AutoResume banner with two résumé pages](docs/assets/autoresume-banner.png)

# AutoResume

Create and edit resumes with a live PDF preview. AutoResume keeps your resumes in one library so you can open, preview, and download them on desktop or mobile.

[How to use](#how-to-use) · [Run with Docker](#run-with-docker) · [Contribute](#contribute)

## How to use

Open your AutoResume instance on a desktop browser. To start your own instance, follow [Run with Docker](#run-with-docker).

1. Choose **Continue as guest** to get started, or sign in to access your library across devices.
2. In **My resumes**, click **New resume**. Use **Import JSON** if you already have an AutoResume export.
3. Edit your resume in **Details**. Click editable text in the PDF preview to find its field, and drag the handles in the outline to reorder sections and entries. Switch off any entries you want to leave out of the PDF.
4. Click **Download PDF** to save the preview as a file. Use **Export JSON** from the **AutoResume** menu or a resume’s library menu to keep an editable backup.

### Mobile and offline access

- Open a resume on mobile to preview it, follow links, or download the PDF. Use a desktop browser to edit.
- Guest resumes stay in the current browser. Use **Export JSON** to back up your work. If you sign in later, go to **Settings → Guest resumes** and click **Import** to copy them into your account.
- Use your browser’s install option to install AutoResume as an app. The production app prepares offline support during your first online visit. If you’re signed in, choose **Make available offline** in a resume’s preview. The saved version is available on that device while your remembered session is still valid.

## Run with Docker

With Docker and Docker Compose installed, clone the repo and create your configuration file.

```sh
git clone https://github.com/bouajilaProg/auto-resume.git
cd auto-resume
cp .env.example .env
```

Set `BETTER_AUTH_SECRET` in `.env` to a private random value. You can generate one with `openssl rand -hex 32`. Then start the app.

```sh
docker compose up --build -d
```

On the machine running Docker, open [http://localhost:16000](http://localhost:16000) and choose **Continue as guest**. Compose includes Typst, runs database migrations at startup, and stores SQLite data and PDFs in a named volume.

- View logs with `docker compose logs -f`, or stop the app with `docker compose down`.
- Check readiness at `/api/health` and liveness at `/api/health/live`.
- If you serve the app at another origin, set `BETTER_AUTH_URL` to its public URL and `PASSKEY_RP_ID` to its hostname.

### Invite people to sign up

Set a separate private `INVITE_SECRET` of at least 32 characters in `.env` and recreate the container. Run the command below in a development checkout with `pnpm install` already run and the same invitation settings in `.env`. Send the resulting token to the person you’re inviting.

```sh
pnpm invite person@example.com
```

The token is tied to that email and expires at the next quarter-hour boundary in `INVITE_TIME_ZONE`, which defaults to `Africa/Tunis`. Existing users can sign in with email, username, or a passkey.

## Resume versions

In the desktop editor, open the resume title to switch versions or create a version from the active one. Each version has its own entry selection, order and appearance. Use the three-dot button next to a version to rename or delete it. Edits to entry text apply wherever that entry is used.

On desktop and mobile, the title shows the resume and active version. Tap the title in the mobile preview to switch versions.

Export JSON includes the shared entries and every version. Import JSON creates a new resume and restores the exported version selections and active version.

## Connect an MCP client

Use a Streamable HTTP MCP client that supports custom headers. Set its URL to `https://your-autoresume-host/api/mcp` and configure `Authorization: Bearer <token>` in the client's secret settings.

To obtain a token, sign in with a separate AutoResume session by sending a JSON POST to `/api/auth/sign-in/email` with `email` and `password`, or to `/api/auth/sign-in/username` with `username` and `password`. Set the `Origin` header to the app's public origin. Use the signed token from the `set-auth-token` response header. It is a session credential. Signing out of that session revokes it.

The client can list and read the account's resumes, create resumes, edit shared content, and create, rename, edit or delete versions. Updates use the revision returned by `get_resume`. On a conflict, read the resume again before retrying. Reload an open web editor to see changes made by an MCP client.

## Contribute

Use Node.js 24+, pnpm 9.15.0, and the Typst CLI. Copy `.env.example` to `.env` if needed and set `BETTER_AUTH_SECRET`, then run:

```sh
pnpm install
pnpm dev
```

Open [https://autoresume.localhost](https://autoresume.localhost). Portless handles local HTTPS and may request `sudo` on first run to set up the proxy and trust its certificate. To run directly on port 16001, use `pnpm dev:direct` and set `BETTER_AUTH_URL=http://localhost:16001` in `.env`.

The web app lives in [`apps/web2`](apps/web2), the API in [`apps/api`](apps/api), and shared resume models and persistence in [`packages/domain`](packages/domain). See the [generator README](packages/generator/README.md) for Typst templates and generator usage, and [AGENTS.md](AGENTS.md) for workspace conventions and commands.

Before opening a pull request, run the checks relevant to your change and describe how you verified it.

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm test:generator
pnpm build && pnpm test:application
```

## License

[MIT](LICENSE)
