import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";
import { createRoot } from "react-dom/client";
import Button from "@atlaskit/button/default/button";
import Textfield from "@atlaskit/textfield";
import AppProvider, { useSetColorMode } from "@atlaskit/app-provider";
import ArrowRight from "@atlaskit/icon/core/arrow-right";
import Plus from "@atlaskit/icon/core/add";
import Settings from "@atlaskit/icon/core/settings";
import Toggle from "@atlaskit/toggle";
import EmptyState from "@atlaskit/empty-state";
import Spinner from "@atlaskit/spinner";
import SectionMessage from "@atlaskit/section-message";
import "@atlaskit/css-reset";
import { emptyRepository, storageScope, type RepositoryState, type ResumeDocument, type SyncState } from "@autoresume/domain/resumeRepository";
import { ResumeDraftSchema } from "@autoresume/domain/draft";
import { ResumeConfigSchema } from "@autoresume/domain/config";
import { auth, sessionAccount } from "./auth";
import { Editor } from "./editor";
import { FileMenu } from "./file-menu";
import { newResume } from "./model";
import { PreviewPage, Thumbnail } from "./preview";
import { RenameDialog, renameResume } from "./rename";
import { connectRepository, db, getAccount, getMode, getPreferences, rememberAccount, rememberRecentResume, removeAssets, savePreferences, setMode,
  type Account, type Preferences } from "./storage";
import "./style.css";
import { ActionMenu, Choice, ConfirmationProvider, Dialog, PropertyField, useConfirmation } from "./ui";


type Connection = Awaited<ReturnType<typeof connectRepository>>;
type Mode = "welcome" | "guest" | "account";
const desktopQuery = matchMedia("(min-width: 900px) and (hover: hover) and (pointer: fine)");
function listenDesktop(callback: () => void) {
  desktopQuery.addEventListener("change", callback);
  return () => desktopQuery.removeEventListener("change", callback);
}
function listenLocation(callback: () => void) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}
const pathname = () => window.location.pathname;
const initialRoute = () => {
  if (location.pathname === "/") history.replaceState(null, "", "/resumes");
};
initialRoute();

function Logo() {
  return <span className="wordmark"><span className="brand-mark" aria-hidden="true" />AutoResume</span>;
}

function Welcome({ login, problem, guest }: { login: (account: Account) => void; problem: string; guest: () => void }) {
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const authenticate = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = event ? new FormData(event.currentTarget) : null;
      const identity = String(form?.get("identity") ?? "").trim().toLowerCase();
      const password = String(form?.get("password") ?? "");
      const result = !form ? await auth.signIn.passkey() : signup
        ? await auth.signUp.email({
          email: identity, name: String(form.get("name") ?? "").trim() || identity.split("@")[0], password,
        }, { headers: { "x-resume-invitation": String(form.get("invitation") ?? "").trim() } })
        : identity.includes("@") ? await auth.signIn.email({ email: identity, password })
          : await auth.signIn.username({ username: identity, password });
      if (result?.error) throw new Error(result.error.message ?? "Sign-in failed.");
      const account = await sessionAccount();
      if (!account) throw new Error("No active account session. Please sign in again.");
      login(account);
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to sign in."); }
    finally { setBusy(false); }
  };
  return <>
    <header className="topbar"><Logo /></header>
    <main className="welcome">
      <h1>{signup ? "Create an account" : "Open your resume workspace"}</h1>
      <p>Sign in to access your resumes across devices, or continue with resumes stored in this browser.</p>
      <form onSubmit={authenticate}>
        {signup && <PropertyField name="name" label="Name">{props => <Textfield {...props} name="name" autoComplete="name" />}</PropertyField>}
        <PropertyField name="identity" label={signup ? "Email" : "Email or username"}>{props =>
          <Textfield {...props} name="identity" type={signup ? "email" : "text"} autoComplete="username" isRequired maxLength={254} />
        }</PropertyField>
        {signup && <PropertyField name="invitation" label="Invitation token">{props =>
          <Textfield {...props} name="invitation" autoComplete="off" spellCheck={false} isRequired maxLength={43} />
        }</PropertyField>}
        <PropertyField name="password" label="Password">{props => <Textfield {...props} name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} isRequired minLength={8} />}</PropertyField>
        <Button type="submit" appearance="primary" isDisabled={busy}>{signup ? "Create account" : "Sign in"}</Button>
      </form>
      <div className="welcome-actions">
        {!signup && <Button isDisabled={busy} onClick={() => void authenticate()}>Use a passkey</Button>}
        <Button appearance="subtle" onClick={() => { setSignup(!signup); setError(""); }}>{signup ? "Back to sign in" : "Create an account"}</Button>
      </div>
      <div className="guest-choice"><Button onClick={guest}>Continue as guest</Button></div>
      {(error || problem) && <div className="notice" role="alert"><SectionMessage appearance="error">{error || problem}</SectionMessage></div>}
    </main>
  </>;
}

function parseThemeChoice(value: string | null) {
  return value === "light" || value === "dark" ? value : "auto";
}

function readThemeChoice() {
  try { return parseThemeChoice(localStorage.getItem("autoresume.theme")); }
  catch { return "auto" as const; }
}

function exportResume(doc: ResumeDocument) {
  const { title, content, configs, activeConfigId } = doc;
  const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, title, content, configs, activeConfigId }, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SettingsDialog({ close, prefs, update, account, accountAction, importGuest, offline }: {
  close: () => void; prefs: Preferences; update: (value: Preferences) => void;
  account: Account | null; accountAction: () => void; importGuest: () => Promise<number>; offline: boolean;
}) {
  const confirm = useConfirmation();
  const [colorMode, setThemeChoice] = useState(readThemeChoice);
  const setColorMode = useSetColorMode();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return <Dialog title="Settings" close={close}>
    <PropertyField name="appearance" label="Appearance">{props => <Choice {...props} value={colorMode}
      options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "auto", label: "Use system setting" }]}
      onChange={value => {
        const theme = parseThemeChoice(value);
        setThemeChoice(theme);
        setColorMode(theme);
        try { localStorage.setItem("autoresume.theme", theme); } catch { /* Browser storage may be disabled. */ }
      }} />}</PropertyField>
    <section><h3>Feature flags</h3>
      <label className="check"><Toggle id="inline-editing" isChecked={prefs.inlineEditing}
        onChange={event => update({ inlineEditing: event.target.checked })} /> Focus fields on double-click</label>
      <p>Double-click editable text in the PDF to focus its field in the Details panel.</p>
      <Button appearance="subtle" onClick={() => update({ inlineEditing: true })}>Reset feature flags</Button>
    </section>
    <section className="account-settings">
      <h3>Account</h3>
      <div className="account-settings-row account-settings-identity">
        <div>
          {account ? <><strong>{account.name}</strong><p>Signed in</p></>
            : <><strong>Guest</strong><p>Resumes are saved in this browser.</p></>}
        </div>
        <Button spacing="compact" appearance="subtle" onClick={accountAction}>{account ? "Sign out" : "Sign in"}</Button>
      </div>
      {account && !offline && <>
        <div className="account-settings-row">
          <div><strong>Guest resumes</strong><p>Copy resumes from this browser into your account.</p></div>
          <Button spacing="compact" aria-label="Import guest resumes" isDisabled={busy} onClick={async () => {
            if (!await confirm("Copy resumes from this browser’s guest library into your account?")) return;
            setBusy(true);
            try { const count = await importGuest(); setMessage(count ? `Imported ${count} resumes.` : "There are no guest resumes to import."); }
            catch (error) { setMessage(String(error instanceof Error ? error.message : error)); }
            finally { setBusy(false); }
          }}>Import</Button>
        </div>
        <div className="account-settings-row">
          <div><strong>Passkeys</strong><p>Sign in with your device instead of a password.</p></div>
          <Button spacing="compact" isDisabled={busy} onClick={async () => {
            setBusy(true);
            try {
              const result = await auth.passkey.addPasskey({ name: "AutoResume" });
              setMessage(result?.error ? result.error.message ?? "Passkey setup failed." : "Passkey added.");
            } catch { setMessage("Passkey setup was canceled or unavailable."); }
            finally { setBusy(false); }
          }}>Add passkey</Button>
        </div>
      </>}
    </section>
    {message && <div className="notice" role="status"><SectionMessage>{message}</SectionMessage></div>}
    <Button appearance="primary" onClick={close}>Done</Button>
  </Dialog>;
}

function App() {
  const confirm = useConfirmation();
  const path = useSyncExternalStore(listenLocation, pathname);
  const desktop = useSyncExternalStore(listenDesktop, () => desktopQuery.matches);
  const [mode, setActiveMode] = useState<Mode>();
  const [account, setAccount] = useState<Account | null>(null);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [state, setState] = useState<RepositoryState>(emptyRepository);
  const [sync, setSync] = useState<SyncState>("offline");
  const [saved, setSaved] = useState(true);
  const [savingNow, setSavingNow] = useState(false);
  const [prefs, setPrefs] = useState<Preferences>({ inlineEditing: true });
  const [loading, setLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [renameId, setRenameId] = useState<string>();
  const [problem, setProblem] = useState("");
  const connection = useRef<Connection | null>(null);
  const saveSequence = useRef(0);
  const go = (next: string, replace = false) => {
    if (location.pathname !== next) history[replace ? "replaceState" : "pushState"](null, "", next);
    dispatchEvent(new PopStateEvent("popstate"));
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const previous = await getMode();
      if (!active) return;
      if (previous === "guest") { setActiveMode("guest"); return; }
      if (previous === "welcome") { setActiveMode("welcome"); return; }
      try {
        const signedIn = await sessionAccount();
        if (signedIn) await rememberAccount(signedIn);
        else {
          const old = await getAccount();
          if (old) {
            const previous = await connectRepository(old.id, () => {});
            previous.repo.dispose();
            await previous.removeSnapshots();
          }
          await rememberAccount(null);
        }
        if (active) { setAccount(signedIn); setActiveMode(signedIn ? "account" : "welcome"); }
      } catch {
        const cached = await getAccount();
        if (active) { setAccount(cached); setActiveMode(cached ? "account" : "welcome"); setOffline(true); }
      }
    })().catch(() => {
      if (active) { setActiveMode("welcome"); setProblem("Browser storage is unavailable."); }
    });
    return () => { active = false; };
  }, []);

  const userId = account?.id ?? null;
  useEffect(() => {
    if (mode !== "guest" && mode !== "account") return;
    let active = true;
    let opened: Connection | undefined;
    setLoading(true);
    void (async () => {
      const id = mode === "guest" ? null : userId;
      const [next, preferences] = await Promise.all([
        connectRepository(id, (snapshot, status) => { if (active) { setState(snapshot); setSync(status); } }),
        getPreferences(id),
      ]);
      if (!active) { next.repo.dispose(); return; }
      opened = next;
      connection.current = next;
      setState(next.repo.state);
      setPrefs(preferences);
      setLoading(false);
      if (id && navigator.onLine) await next.repo.load();
    })().catch(() => {
      if (active) { setProblem("Your resumes could not be opened from browser storage."); setLoading(false); }
    });
    return () => { active = false; opened?.repo.dispose(); connection.current = null; };
  }, [mode, userId]);

  useEffect(() => {
    const reconnect = async () => {
      if (mode !== "account") { setOffline(false); return; }
      try {
        const live = await sessionAccount();
        if (live?.id !== userId) {
          connection.current?.repo.dispose();
          await connection.current?.removeSnapshots();
          await rememberAccount(null);
          setAccount(null);
          setActiveMode("welcome");
          return;
        }
        await rememberAccount(live);
        setOffline(false);
        await connection.current?.repo.load();
      } catch { setOffline(true); }
    };
    const disconnect = () => setOffline(true);
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", disconnect);
    return () => { window.removeEventListener("online", reconnect); window.removeEventListener("offline", disconnect); };
  }, [mode, userId]);

  const scope = storageScope(userId);
  const guest = mode === "guest";
  const persist = (doc: ResumeDocument, create = false) => {
    const current = connection.current;
    if (!current) return;
    current.repo.put(doc, create ? "create" : undefined);
    const sequence = ++saveSequence.current;
    setSaved(false);
    void current.saved().then(() => { if (sequence === saveSequence.current) setSaved(true); })
      .catch(() => setProblem("Your latest changes could not be saved on this device."));
  };
  const saveNow = async () => {
    const current = connection.current;
    if (!current || savingNow) return;
    setSavingNow(true);
    try {
      await current.saved();
      if (current.repo.userId && navigator.onLine) {
        await current.repo.flush();
        await current.saved();
      }
    } catch { setProblem("Your latest changes could not be saved on this device."); }
    finally { setSavingNow(false); }
  };
  const openGuest = () => {
    void setMode("guest").then(() => {
      setState(emptyRepository()); setProblem(""); setActiveMode("guest"); setAccount(null);
      void navigator.storage?.persist?.();
    }).catch(() => setProblem("Browser storage is unavailable."));
  };
  const login = (next: Account) => {
    void Promise.all([rememberAccount(next), setMode("account")]).then(() => {
      setState(emptyRepository()); setAccount(next); setActiveMode("account"); setOffline(false); setProblem("");
    }).catch(() => setProblem("Could not open account storage."));
  };
  const exitAccount = async () => {
    if (!account) { setShowSettings(false); setActiveMode("welcome"); return; }
    try {
      const connectionAtLogout = connection.current;
      const { error } = await auth.signOut();
      if (error) throw new Error(error.message);
      connectionAtLogout?.repo.dispose();
      await connectionAtLogout?.removeSnapshots();
      await rememberAccount(null);
      setShowSettings(false);
      openGuest();
      go("/resumes");
    } catch { setProblem("Sign-out could not be completed. Please try again while online."); }
  };
  const importGuest = async () => {
    const current = connection.current;
    if (!current || !userId) throw new Error("Sign in to import guest resumes.");
    const source = await connectRepository(null, () => {});
    const resumes = Object.values(source.repo.state.documents);
    source.repo.dispose();
    if (!resumes.length) return 0;
    if (resumes.length > 100) throw new Error("The server supports at most 100 resumes per import.");
    const store = await db();
    const key = scope + "guest-import";
    const previous = await store.get("state", key);
    const batch = previous ? JSON.parse(previous) as { batchId: string; resumes: ResumeDocument[] }
      : { batchId: crypto.randomUUID(), resumes };
    await store.put("state", JSON.stringify(batch), key);
    const response = await current.repo.requestForAccount("/api/resumes/sync", {
      method: "POST", body: JSON.stringify({ action: "import", ...batch }),
    });
    if (!response.ok) throw new Error("Guest import did not finish. Retry to resume the same import.");
    await store.delete("state", key);
    await current.repo.load();
    return batch.resumes.length;
  };
  const documents = Object.values(state.documents).sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title));
  const match = path.match(/^\/resumes\/([a-zA-Z0-9_-]+)(\/edit)?\/?$/);
  const active = match && state.documents[match[1]];
  const activeId = active?.id;
  useEffect(() => {
    if (activeId && connection.current?.repo.userId === userId) rememberRecentResume(scope, activeId);
  }, [activeId, scope, userId]);
  const importFile = useRef<HTMLInputElement>(null);
  const importResume = async (file: File, openAfterImport: boolean) => {
    const destination = connection.current;
    if (!destination) return;
    try {
      if (file.size > 10_000_000) throw new Error("Resume data must be under 10 MB.");
      const data = JSON.parse(await file.text());
      if (data?.version !== 1 || typeof data.title !== "string" || !data.title.trim() ||
          data.title.length > 200 || !Array.isArray(data.configs) || data.configs.length === 0) {
        throw new Error("Choose a valid AutoResume JSON export.");
      }
      const content = ResumeDraftSchema.parse(data.content);
      const configs = ResumeConfigSchema.array().parse(data.configs);
      if (!configs.some(config => config.id === data.activeConfigId)) throw new Error("The active configuration is missing.");
      if (connection.current !== destination) return;
      const id = crypto.randomUUID();
      persist({ id, title: data.title, content, configs, activeConfigId: data.activeConfigId,
        revision: 1, orderIndex: nextOrder }, true);
      if (openAfterImport) go(`/resumes/${id}/edit`);
    } catch {
      setProblem("Could not import this file. Choose a valid AutoResume JSON export under 10 MB.");
    }
  };
  const canEdit = desktop && (!offline || guest);
  const isEditor = Boolean(active && canEdit);
  const renaming = renameId ? state.documents[renameId] : undefined;
  const nextOrder = Math.min(100_000, Math.max(-1, ...documents.map(doc => doc.orderIndex)) + 1);
  const create = () => {
    const draft = newResume("Untitled resume", nextOrder);
    persist(draft, true);
    go(`/resumes/${draft.id}/edit`);
  };
  useEffect(() => {
    if (!active) return;
    const editPath = /\/edit\/?$/.test(path);
    if (!desktop && editPath) go(`/resumes/${active.id}`, true);
    if (canEdit && !editPath) go(`/resumes/${active.id}/edit`, true);
  }, [desktop, canEdit, path, active]);

  if (!mode || loading || (mode !== "welcome" && !connection.current && !problem)) {
    return <main className="empty"><Logo /><p role="status"><Spinner label="Opening your workspace" /> Opening your workspace…</p></main>;
  }
  if (mode === "welcome") return <Welcome login={login} problem={problem} guest={openGuest} />;
  const saveStatus = !saved ? "Saving…" : guest ? ""
    : sync === "saving" ? "Syncing…" : sync === "conflict" ? "Sync conflict"
    : sync === "error" ? "Sync needs attention" : offline || sync === "offline" ? "Offline" : "Saved";
  return <>
    {canEdit && <input ref={importFile} type="file" accept=".json,application/json" hidden onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) void importResume(file, isEditor);
    }} />}
    {problem && <div className="notice" role="alert"><SectionMessage appearance="error">{problem} <Button onClick={() => setProblem("")}>Dismiss</Button></SectionMessage></div>}
    {sync === "conflict" && <div className="notice" role="status"><SectionMessage appearance="warning">A newer copy exists on the server. <Button onClick={() => void connection.current?.repo.preserveConflicts()}>Recover my edits as a copy</Button></SectionMessage></div>}
    {active ? isEditor
      ? <Editor key={scope + active.id} doc={active} scope={scope} guest={guest} focusOnDoubleClick={prefs.inlineEditing} status={saveStatus} saveToAccount={!guest && !offline}
        save={persist} saveNow={saveNow} savingNow={savingNow} settings={() => setShowSettings(true)}
        fileMenu={<FileMenu scope={scope} documents={state.documents} onNew={create} onLibrary={() => go("/resumes")}
          onOpen={id => go(`/resumes/${id}/edit`)} onImport={() => importFile.current?.click()}
          onExport={() => exportResume(active)} />} />
      : <PreviewPage key={scope + active.id} doc={active} scope={scope} guest={guest} canEdit={canEdit} offlineAccount={!guest && offline} go={go} />
      : <>
        <header className="topbar"><Logo /><div className="top-actions">
          <span className="library-account">{guest ? "Guest" : account?.name}</span>
          <Button iconBefore={Settings} onClick={() => setShowSettings(true)}>Settings</Button>
        </div></header>
        <main className="library">
          <div className="library-heading"><div><h1>My resumes</h1>
            {guest && <p>Saved in this browser</p>}{!guest && offline && <p>Offline · previously synced resumes</p>}</div>
            {canEdit && <div className="top-actions">
              <Button onClick={() => importFile.current?.click()}>Import JSON</Button>
              <Button appearance="primary" iconBefore={Plus} onClick={create}>New resume</Button>
            </div>}
          </div>
          {match && <div className="notice" role="status"><SectionMessage>This resume isn’t available in the current library.</SectionMessage></div>}
          {documents.length === 0 ? <EmptyState header="No resumes yet"
            description={canEdit ? "Create a resume to get started." : "Create a resume on desktop to see it here."} /> : <div className="resume-grid">
            {documents.map(doc => <article className="resume-card" key={doc.id}>
              <ActionMenu label={`Actions for ${doc.title}`} actions={[{ label: "Export JSON", run: () => exportResume(doc) }, ...(canEdit ? [
                { label: "Rename", run: () => setRenameId(doc.id) },
                { label: "Duplicate", run: () => {
                  const title = `Copy of ${doc.title}`.slice(0, 200);
                  persist({ ...structuredClone(doc), id: crypto.randomUUID(), title, content: { ...doc.content, name: title }, orderIndex: nextOrder, revision: 1 }, true);
                } },
                { label: "Delete", destructive: true, run: () => { void (async () => {
                  if (!await confirm(`Delete “${doc.title}”?`)) return;
                  connection.current?.repo.remove(doc.id);
                  void removeAssets(scope, doc.id).catch(() => {});
                })(); } },
              ] : [])]}>
              <a href={`/resumes/${doc.id}${canEdit ? "/edit" : ""}`} onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault(); go(`/resumes/${doc.id}${canEdit ? "/edit" : ""}`);
              }} className="card-link">
                <Thumbnail doc={doc} scope={scope} guest={guest} />
                <div className="card-caption"><div><h2>{doc.title}</h2><p>{doc.content.description}</p></div><ArrowRight label="" /></div>
              </a>
              </ActionMenu>
            </article>)}
          </div>}
        </main>
      </>}
    {renaming && <RenameDialog key={renaming.id} title={renaming.title}
      apply={title => persist(renameResume(renaming, title))} close={() => setRenameId(undefined)} />}
    {showSettings && <SettingsDialog close={() => setShowSettings(false)} prefs={prefs} account={account} offline={offline}
      update={value => { setPrefs(value); void savePreferences(userId, value).catch(() => setProblem("Settings could not be saved.")); }}
      accountAction={() => void exitAccount()} importGuest={importGuest} />}
  </>;
}

createRoot(document.getElementById("root")!).render(<AppProvider defaultColorMode={readThemeChoice()}><ConfirmationProvider><App /></ConfirmationProvider></AppProvider>);
