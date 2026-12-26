import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Button from "@atlaskit/button/default/button";
import IconButton from "@atlaskit/button/icon/button";
import { DropdownItem, DropdownItemGroup } from "@atlaskit/dropdown-menu";
import { DropdownMenu } from "@atlaskit/dropdown-menu/dropdown-menu";
import ChevronDown from "@atlaskit/icon/core/chevron-down";
import ArrowLeft from "@atlaskit/icon/core/arrow-left";
import Download from "@atlaskit/icon/core/download";
import Minus from "@atlaskit/icon/core/minus";
import Plus from "@atlaskit/icon/core/add";
import CheckMark from "@atlaskit/icon/core/check-mark";
import Spinner from "@atlaskit/spinner";
import SectionMessage from "@atlaskit/section-message";
import type { ResumeDocument } from "@autoresume/domain/resumeRepository";
import { assemble, configuration } from "./model";
import { compilePdf, downloadPdf } from "./pdf";
import { ResumeVersionTitle } from "./resume-menu";
import { pin, pinned, readAsset, saveAsset } from "./storage";

const renders = new Map<string, Promise<Blob>>();
export function usePdf(doc: ResumeDocument, scope: string, enabled: boolean, guest: boolean, offlineCopy?: string, offlineOnly = false) {
  const resume = useMemo(() => assemble(doc), [doc]);
  const source = JSON.stringify(resume);
  const signature = `layout-5:${source}`;
  const legacySource = JSON.stringify({ ...resume, appearance: configuration(doc).appearance });
  const savedSource = offlineCopy?.replace(/^layout-\d+:/, "");
  const savedSignature = savedSource === source || savedSource === legacySource ? offlineCopy : undefined;
  const available = !offlineOnly || Boolean(savedSignature);
  const [current, setCurrent] = useState<{ signature: string; blob: Blob; resume: typeof resume }>();
  const [failure, setFailure] = useState<{ signature: string; message: string }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled || !available) return;
    let active = true;
    const timer = setTimeout(async () => {
      const key = scope + doc.id + signature;
      const existing = renders.get(key);
      const task = existing ?? (async () => {
        const cached = await readAsset(scope, doc.id, "pdf", savedSignature ?? signature);
        if (cached) return cached;
        const blob = await compilePdf(JSON.parse(source));
        if (guest && active) await saveAsset(scope, doc.id, "pdf", signature, blob).catch(() => {});
        return blob;
      })();
      if (!existing) renders.set(key, task);
      try {
        const blob = await task;
        if (active) { setCurrent({ signature, blob, resume: JSON.parse(source) }); setFailure(undefined); }
      } catch (error) {
        if (active) setFailure({ signature, message: error instanceof Error ? error.message : String(error) });
      } finally { if (renders.get(key) === task) renders.delete(key); }
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [scope, doc.id, signature, source, savedSignature, enabled, available, attempt, guest]);
  return { signature, current, blob: current?.blob, available, ready: available && current?.signature === signature,
    error: failure?.signature === signature ? failure.message : undefined,
    retry: () => setAttempt(value => value + 1) };
}

const modules = () => import("./pdf-viewer");
export function Thumbnail({ doc, scope, guest }: { doc: ResumeDocument; scope: string; guest: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [image, setImage] = useState("");
  const { blob, signature, ready } = usePdf(doc, scope, visible, guest);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "140px" });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!blob || !ready) return;
    let active = true;
    let url: string | undefined;
    void (async () => {
      const cached = await readAsset(scope, doc.id, "thumbnail", signature);
      const thumbnail = cached ?? await (await modules()).thumbnail(blob);
      if (!active) return;
      if (!cached && guest) void saveAsset(scope, doc.id, "thumbnail", signature, thumbnail).catch(() => {});
      url = URL.createObjectURL(thumbnail);
      setImage(url);
    })().catch(() => {});
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [blob, doc.id, scope, signature, guest, ready]);
  return <div ref={ref} className="thumbnail" aria-hidden="true">
    {image && ready ? <img src={image} alt="" width={190} height={246} /> : <div className="paper-placeholder"><Spinner size="small" label="Preparing thumbnail" /></div>}
  </div>;
}

export function Viewer({ blob, label, removePageBorders = false }: { blob: Blob; label: string; removePageBorders?: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const viewer = useRef<HTMLDivElement>(null);
  const controls = useRef<{ scale: (value: string) => void; zoom: (direction: number) => string }>(null);
  const scale = useRef("page-width");
  const [zoomLevel, setZoomLevel] = useState("page-width");
  const [ready, setReady] = useState(false);
  const chooseScale = (value: "1" | "page-width") => {
    scale.current = value;
    controls.current?.scale(value);
    setZoomLevel(value);
  };
  const step = (direction: number) => {
    if (!controls.current) return;
    scale.current = controls.current.zoom(direction);
    setZoomLevel(scale.current);
  };
  const scrollPosition = useRef({ left: 0, top: 0 });
  const [error, setError] = useState("");
  useLayoutEffect(() => {
    let active = true;
    let dispose: (() => void) | undefined;
    if (!container.current || !viewer.current) return;
    const outer = container.current;
    const inner = viewer.current;
    const position = scrollPosition.current;
    void modules().then(async module => {
      if (!active) return;
      const result = await module.openPdf(blob, outer, inner, () => active, position, scale.current, removePageBorders);
      if (!result) return;
      if (!active) { result.dispose(); return; }
      dispose = result.dispose;
      controls.current = result;
      setReady(true);
    }).catch(() => { if (active) setError("This PDF could not be displayed. You can still download it."); });
    return () => {
      if (dispose) scrollPosition.current = { left: outer.scrollLeft, top: outer.scrollTop };
      active = false;
      dispose?.();
      controls.current = null;
    };
  }, [blob, removePageBorders]);
  return <div className="pdf-viewer">
    {error && <p role="alert">{error}</p>}
    <div className="viewer-viewport">
      <div ref={container} className="viewer-scroll" tabIndex={0} aria-label={label}><div ref={viewer} className="pdfViewer" /></div>
    </div>
    <div className="viewer-tools" role="group" aria-label="PDF zoom">
      <IconButton appearance="subtle" spacing="compact" label="Zoom out" isDisabled={!ready} onClick={() => step(-1)} icon={Minus} />
      <DropdownMenu placement="top" spacing="compact"
        trigger={({ triggerRef, ...props }) => <Button {...props} ref={triggerRef} appearance="subtle"
          spacing="compact" iconAfter={ChevronDown} aria-label="Zoom level" isDisabled={!ready}>
          {zoomLevel === "page-width" ? "Fit width" : `${Math.round(Number(zoomLevel) * 100)}%`}
        </Button>}>
        <DropdownItemGroup>
          <DropdownItem isSelected={zoomLevel === "page-width"} onClick={() => chooseScale("page-width")}>Fit width</DropdownItem>
          <DropdownItem isSelected={zoomLevel === "1"} onClick={() => chooseScale("1")}>100%</DropdownItem>
        </DropdownItemGroup>
      </DropdownMenu>
      <IconButton appearance="subtle" spacing="compact" label="Zoom in" isDisabled={!ready} onClick={() => step(1)} icon={Plus} />
    </div>
  </div>;
}

export function PreviewPage({ doc, scope, guest, canEdit, offlineAccount, go, selectVersion }: {
  doc: ResumeDocument; scope: string; guest: boolean; canEdit: boolean; offlineAccount: boolean; go: (path: string) => void;
  selectVersion: (id: string) => void;
}) {
  const [offlineVersionId, setOfflineVersionId] = useState<string>();
  const [pinnedSignature, setPinned] = useState<string>();
  const selectedDoc = offlineAccount && offlineVersionId ? { ...doc, activeConfigId: offlineVersionId } : doc;
  const version = configuration(selectedDoc);
  const pdf = usePdf(selectedDoc, scope, true, guest, offlineAccount ? pinnedSignature : undefined, offlineAccount);
  const [pinError, setPinError] = useState("");
  useEffect(() => {
    let active = true;
    void pinned(scope, doc.id).then(signature => {
      if (active) setPinned(signature);
    }).catch(() => {});
    return () => { active = false; };
  }, [doc.id, scope, offlineAccount]);
  return <>
    <header className="topbar">
      <Button appearance="subtle" iconBefore={ArrowLeft} onClick={() => go("/resumes")}>My resumes</Button>
      <div className="preview-title">
        <DropdownMenu placement="bottom-start" spacing="compact" trigger={({ triggerRef, ...props }) =>
          <Button {...props} ref={triggerRef} appearance="subtle" iconAfter={ChevronDown}
            aria-label={`Switch version for ${doc.title} / ${version.name}`}>
            <ResumeVersionTitle title={doc.title} version={version.name} />
          </Button>}>
          <DropdownItemGroup title="Versions">
            {doc.configs.map(item => <DropdownItem key={item.id} isSelected={item.id === version.id}
              elemAfter={item.id === version.id ? <CheckMark label="Current version" size="small" /> : undefined}
              shouldTitleWrap onClick={() => {
                if (item.id === version.id) return;
                if (offlineAccount) setOfflineVersionId(item.id);
                else { setOfflineVersionId(undefined); selectVersion(item.id); }
              }}>{item.name}</DropdownItem>)}
          </DropdownItemGroup>
        </DropdownMenu>
      </div>
      <div className="top-actions">
        {canEdit && <Button onClick={() => go(`/resumes/${doc.id}/edit`)}>Edit</Button>}
        <Button appearance="primary" iconBefore={Download} isDisabled={!pdf.ready}
          onClick={() => { if (pdf.blob) downloadPdf(pdf.blob, doc.title); }}>Download PDF</Button>
      </div>
    </header>
    <main className="preview-page">
      <div className="preview-info"><p>{doc.content.description}</p>
        {!guest && !offlineAccount && <Button isDisabled={!pdf.ready || pinnedSignature === pdf.signature} onClick={() => {
          if (!pdf.blob) return;
          void pin(scope, doc.id, pdf.signature, pdf.blob).then(() => {
            setPinned(pdf.signature); setPinError("");
            void navigator.storage?.persist?.();
          }).catch(() => setPinError("This resume could not be saved for offline use."));
        }}>{pinnedSignature === pdf.signature ? "Available offline" : "Make available offline"}</Button>}
      </div>
      {pinError && <p role="alert">{pinError}</p>}
      {!pdf.available ? <p className="empty" role="status">Connect to open this version. It hasn’t been saved for offline use on this device.</p>
        : <>
          {pdf.error && <div className="notice" role="alert"><SectionMessage appearance="error">{pdf.error} <Button onClick={pdf.retry}>Retry</Button></SectionMessage></div>}
          {!pdf.ready && !pdf.error && <p className="notice" role="status"><Spinner size="small" label="Rendering PDF" />{pdf.blob ? "Updating preview…" : "Preparing preview…"}</p>}
          {pdf.ready && pdf.blob && <Viewer blob={pdf.blob} label={`${doc.title} / ${version.name} PDF preview`} />}
        </>}
    </main>
  </>;
}
