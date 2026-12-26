import { useEffect, useId, useRef, useState } from "react";
import Button from "@atlaskit/button/default/button";
import IconButton from "@atlaskit/button/icon/button";
import { DropdownItem, DropdownItemGroup } from "@atlaskit/dropdown-menu";
import { DropdownMenu } from "@atlaskit/dropdown-menu/dropdown-menu";
import ChevronDown from "@atlaskit/icon/core/chevron-down";
import CheckMark from "@atlaskit/icon/core/check-mark";
import MoreIcon from "@atlaskit/icon/core/show-more-horizontal";
import Plus from "@atlaskit/icon/core/add";
import { activeResumeVersion, copyResumeVersion, MAX_RESUME_VERSIONS } from "@autoresume/domain/config";
import type { ResumeDocument } from "@autoresume/domain/resumeRepository";
import { NameForm, renameResume } from "./rename";
import { useConfirmation } from "./ui";

export function ResumeVersionTitle({ title, version }: { title: string; version: string }) {
  return <span className="resume-version-title" title={`${title} / ${version}`}>
    <span>{title}</span><span aria-hidden="true"> / </span><span>{version}</span>
  </span>;
}

export function ResumeMenu({ doc, update, remove }: {
  doc: ResumeDocument;
  update: (next: ResumeDocument) => void;
  remove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [actions, setActions] = useState<string>();
  const [editing, setEditing] = useState<{ kind: "resume" | "new" } | { kind: "version"; id: string }>();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useId();
  const confirm = useConfirmation();
  const active = activeResumeVersion(doc);
  const edited = editing?.kind === "version" ? doc.configs.find(version => version.id === editing.id) : undefined;
  const latest = useRef(doc);
  useEffect(() => { latest.current = doc; }, [doc]);

  const close = (restoreFocus = false) => {
    setOpen(false);
    setActions(undefined);
    setEditing(undefined);
    if (restoreFocus) trigger.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Node) || root.current?.contains(target)) return;
      if (document.getElementById(`${panel}-version-actions`)?.contains(target)) return;
      close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open, panel]);

  const deleteVersion = async (id: string, name: string) => {
    close(true);
    if (!await confirm(`Delete version “${name}”? Its shared entries will remain in the resume.`)) return;
    const current = latest.current;
    const configs = current.configs.filter(version => version.id !== id);
    if (!configs.length || configs.length === current.configs.length) return;
    const currentVersion = activeResumeVersion(current);
    update({ ...current, configs, activeConfigId: currentVersion.id === id ? configs[0].id : currentVersion.id });
  };

  const openForm = (next: NonNullable<typeof editing>) => {
    setActions(undefined);
    setEditing(next);
  };
  const backToVersions = () => {
    setEditing(undefined);
    trigger.current?.focus();
  };
  const heading = editing?.kind === "new" ? "New version"
    : editing?.kind === "version" && edited ? "Rename version" : editing?.kind === "resume" ? "Rename resume" : "Versions";
  return <div className="document-title" data-open={open || undefined} ref={root} onKeyDown={event => {
    if (event.key === "Escape" && open && !actions) {
      event.stopPropagation();
      if (editing) backToVersions();
      else close(true);
    }
  }}>
    <Button ref={trigger} appearance="subtle" iconAfter={ChevronDown} aria-label={`Resume options for ${doc.title} / ${active.name}`}
      aria-expanded={open} aria-controls={open ? panel : undefined}
      onClick={() => open ? close() : setOpen(true)}><ResumeVersionTitle title={doc.title} version={active.name} /></Button>
    {open && <div id={panel} className="resume-title-panel" role="group" aria-label="Resume options">
      <h2>{heading}</h2>
      {editing && (editing.kind !== "version" || edited)
        ? <div className="resume-name-form"><NameForm
          title={editing.kind === "resume" ? doc.title : edited?.name ?? ""}
          kind={editing.kind === "resume" ? "resume" : "version"} creating={editing.kind === "new"} close={backToVersions}
          apply={name => {
            if (editing.kind === "resume") update(renameResume(doc, name));
            if (editing.kind === "version") update({ ...doc, configs: doc.configs.map(version => version.id === editing.id ? { ...version, name } : version) });
            if (editing.kind === "new" && doc.configs.length < MAX_RESUME_VERSIONS) {
              const version = copyResumeVersion(active, crypto.randomUUID(), name);
              update({ ...doc, configs: [...doc.configs, version], activeConfigId: version.id });
            }
          }} /></div>
        : <>
          <ul className="resume-version-list">
              {doc.configs.map(version => <li key={version.id}>
                <div className="resume-version-row">
                  <button type="button" className="resume-option resume-version-select" aria-current={version.id === active.id ? "true" : undefined}
                    title={version.name} onClick={() => {
                      if (version.id !== active.id) update({ ...doc, activeConfigId: version.id });
                      close(true);
                    }}>
                    <span>{version.name}</span>{version.id === active.id && <CheckMark label="" size="small" />}
                  </button>
                  <DropdownMenu placement="right-start" spacing="compact" isOpen={actions === version.id}
                    onOpenChange={({ isOpen }) => setActions(current => isOpen ? version.id : current === version.id ? undefined : current)}
                    trigger={({ triggerRef, ...props }) => <IconButton {...props} ref={triggerRef}
                      appearance="subtle" spacing="compact" icon={MoreIcon} label={`Actions for version ${version.name}`} />}>
                    <div id={actions === version.id ? `${panel}-version-actions` : undefined}>
                      <DropdownItemGroup>
                        <DropdownItem onClick={() => openForm({ kind: "version", id: version.id })}>Rename version</DropdownItem>
                        <DropdownItem appearance="danger" isDisabled={doc.configs.length === 1}
                          onClick={() => void deleteVersion(version.id, version.name)}>Delete version</DropdownItem>
                      </DropdownItemGroup>
                    </div>
                  </DropdownMenu>
                </div>
              </li>)}
          </ul>
          <button type="button" className="resume-option" disabled={doc.configs.length >= MAX_RESUME_VERSIONS}
            onClick={() => openForm({ kind: "new" })}><Plus label="" size="small" />New version</button>
          <div className="resume-title-actions">
            <button type="button" className="resume-option" onClick={() => openForm({ kind: "resume" })}>Rename resume</button>
            <button type="button" className="resume-option resume-option-danger" onClick={() => { close(true); remove(); }}>Delete resume</button>
          </div>
        </>}
    </div>}
  </div>;
}
