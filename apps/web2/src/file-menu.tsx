import { useState } from "react";
import Button from "@atlaskit/button/default/button";
import { DropdownItem, DropdownItemGroup } from "@atlaskit/dropdown-menu";
import { DropdownMenu } from "@atlaskit/dropdown-menu/dropdown-menu";
import AddIcon from "@atlaskit/icon/core/add";
import ChevronDown from "@atlaskit/icon/core/chevron-down";
import ChevronRight from "@atlaskit/icon/core/chevron-right";
import ClockIcon from "@atlaskit/icon/core/clock";
import DownloadIcon from "@atlaskit/icon/core/download";
import FileIcon from "@atlaskit/icon/core/file";
import FolderOpenIcon from "@atlaskit/icon/core/folder-open";
import UploadIcon from "@atlaskit/icon/core/upload";
import type { ResumeDocument } from "@autoresume/domain/resumeRepository";
import { recentResumeIds } from "./storage";

export function FileMenu({ scope, documents, onNew, onLibrary, onOpen, onImport, onExport }: {
  scope: string;
  documents: Record<string, ResumeDocument>;
  onNew: () => void;
  onLibrary: () => void;
  onOpen: (id: string) => void;
  onImport: () => void;
  onExport: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const recent = recentIds.flatMap(id => Object.hasOwn(documents, id) ? [documents[id]] : []);

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };

  return <div className="editor-brand"><DropdownMenu isOpen={open} spacing="compact" placement="bottom-start" onOpenChange={({ isOpen }) => {
    if (isOpen) setRecentIds(recentResumeIds(scope));
    setOpen(isOpen);
  }} trigger={({ triggerRef, ...props }) =>
    <Button {...props} ref={triggerRef} appearance="subtle" isSelected={false} iconAfter={ChevronDown} aria-label="AutoResume file menu">
      <span className="editor-wordmark">
        <svg className="editor-brand-mark" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M1.5 20.5 9 5.5l7.5 15M4.5 14.5h9M13 13.5l8-8m-4.5 0H21V10"
            stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        autoresume
      </span>
    </Button>}>
    <DropdownItemGroup>
      <DropdownItem elemBefore={<AddIcon label="" />} onClick={() => run(onNew)}>New resume</DropdownItem>
      <DropdownItem elemBefore={<FolderOpenIcon label="" />} onClick={() => run(onLibrary)}>Open library</DropdownItem>
      <DropdownMenu spacing="compact" placement="right-start" trigger={({ triggerRef, ...props }) =>
        <DropdownItem {...props} ref={triggerRef} elemBefore={<ClockIcon label="" />}
          elemAfter={<ChevronRight label="" size="small" />}>Open recent</DropdownItem>}>
        <DropdownItemGroup>
          {recent.length === 0 && <DropdownItem isDisabled>No recent resumes</DropdownItem>}
          {recent.map(doc => <DropdownItem key={doc.id} title={doc.title} shouldTitleWrap={false}
            elemBefore={<FileIcon label="" />} onClick={() => run(() => onOpen(doc.id))}>{doc.title}</DropdownItem>)}
        </DropdownItemGroup>
      </DropdownMenu>
      <DropdownItem elemBefore={<UploadIcon label="" />} onClick={() => run(onImport)}>Import JSON</DropdownItem>
      <DropdownItem elemBefore={<DownloadIcon label="" />} onClick={() => run(onExport)}>Export JSON</DropdownItem>
    </DropdownItemGroup>
  </DropdownMenu></div>;
}
