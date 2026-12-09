import { useMemo } from "react";
import type { MouseEvent } from "react";
import type { Resume } from "bouajila-resume-generator/types";
import { Viewer } from "./preview";
import type { EditorGroup } from "./model";
import { pdfFieldAt, pdfFields } from "./pdf-fields";

export function PdfEditor({ blob, resume, title, groups, fields, focusOnDoubleClick, choose }: {
  blob: Blob; resume: Resume; title: string; groups: EditorGroup[];
  fields: Partial<Record<EditorGroup, string[]>>;
  focusOnDoubleClick: boolean;
  choose: (group: EditorGroup, id?: number, field?: string) => void;
}) {
  const editable = useMemo(() => pdfFields(resume, groups, fields), [resume, groups, fields]);

  function fieldAt(event: MouseEvent<HTMLDivElement>) {
    if (event.target instanceof Element) {
      return pdfFieldAt(editable, event.target, event.clientX, event.clientY);
    }
  }

  function selectText(event: MouseEvent<HTMLDivElement>) {
    const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>(".annotationLayer a[href]");
    if (link) {
      event.preventDefault();
      const field = fieldAt(event);
      if (field) choose(field.group, field.id, field.field);
      return;
    }

    if (event.detail !== 1 || window.getSelection()?.isCollapsed === false) return;
    const field = fieldAt(event);
    if (field) choose(field.group, field.id);
  }

  function editText(event: MouseEvent<HTMLDivElement>) {
    if (!focusOnDoubleClick) return;
    const field = fieldAt(event);
    if (!field) return;
    window.getSelection()?.removeAllRanges();
    choose(field.group, field.id, field.field);
  }

  return <div className="live-pdf" onClick={selectText} onAuxClick={selectText} onDoubleClick={editText}>
    <Viewer blob={blob} label={`${title} live PDF`} removePageBorders />
  </div>;
}
