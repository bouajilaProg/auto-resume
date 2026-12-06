import { useEffect, useId, useRef, useState } from "react";
import type { DragEvent } from "react";
import Button from "@atlaskit/button/new";
import Textfield from "@atlaskit/textfield";
import { ArrowLeft, ArrowUp, ArrowDown, ChevronDown, CircleAlert, Download, GripVertical, Pencil, Plus, Redo2, Save, Settings, Undo2 } from "lucide-react";
import { DEFAULT_CONFIG } from "@autoresume/domain/config";
import { DEFAULT_RESUME } from "@autoresume/domain/defaults";
import type { ResumeDocument } from "@autoresume/domain/resumeRepository";
import { CONTACT_TYPES, PROFICIENCY_LEVELS } from "bouajila-resume-generator/types";
import type { ResumeAppearance, SectionTypeValue } from "bouajila-resume-generator/types";
import { blankEntry, classicAppearance, configuration, editorGroups, editorLabel, entryTitle, isSkill, itemErrors, listEntries,
  replaceEntries, sections, skillGroup, type EditorGroup, type Entry } from "./model";
import { downloadPdf } from "./pdf";
import { usePdf } from "./preview";
import { PdfEditor } from "./pdf-editor";
import { RenameDialog, renameResume } from "./rename";
import { pin } from "./storage";

const fields: Partial<Record<EditorGroup, string[]>> = {
  profile: ["name", "location", "description"],
  personalInfo: ["type", "value"],
  work_experience: ["jobTitle", "company", "location", "startDate", "endDate", "summary", "highlights", "keywords"],
  education: ["degreeType", "degreeName", "institution", "startDate", "endDate", "summary", "highlights", "keySkills"],
  project: ["title", "summary", "highlights", "tools", "projectLink"],
  certification: ["name", "issuingOrganization", "issueDate"],
  extracurricular: ["activityName", "startDate", "endDate"], hobbies: ["name", "description"],
  languages: ["name", "proficiency"],
};
const label = (field: string) => {
  if (field === "projectLink") return "Website URL";
  const spaced = field.replace(/([A-Z])/g, " $1").toLowerCase();
  return spaced[0].toUpperCase() + spaced.slice(1);
};
const longFields = ["summary", "description", "highlights"];
type DragTarget = { type: "section"; section: SectionTypeValue } | { type: "entry"; group: EditorGroup; id: number };

function Field({ field, value, error, onChange }: { field: string; value: Entry[string]; error?: string; onChange: (value: string | string[]) => void }) {
  const errorId = useId();
  const options = field === "type" ? CONTACT_TYPES : field === "degreeType" ? ["BS", "MS", "PhD"]
    : field === "proficiency" ? PROFICIENCY_LEVELS : undefined;
  const text = Array.isArray(value) ? value.join("\n") : String(value ?? "");
  const validation = error ? { "aria-invalid": true, "aria-describedby": errorId } : {};
  return <div className="item-field" data-resume-field={field}><label className="field">
    <span>{label(field)}{field === "highlights" && <small> (one per line)</small>}</span>
    {options ? <select {...validation} value={text} onChange={event => onChange(event.target.value)}>
      {options.map(item => <option key={item}>{item}</option>)}
    </select> : longFields.includes(field) ? <textarea {...validation} value={text} rows={field === "highlights" ? 4 : 3}
      onChange={event => onChange(field === "highlights" ? event.target.value.split("\n") : event.target.value)} />
      : <Textfield {...validation} isInvalid={Boolean(error)} value={text} type="text" onChange={event => onChange(event.currentTarget.value)} />}
  </label>{error && <span className="field-error" id={errorId}>{error}</span>}</div>;
}

type History = { undo: ResumeDocument[]; redo: ResumeDocument[]; last: string };
export function Editor({ doc, scope, guest, focusOnDoubleClick, status, save, saveNow, savingNow, go, settings }: {
  doc: ResumeDocument; scope: string; guest: boolean; focusOnDoubleClick: boolean; status: string;
  save: (doc: ResumeDocument) => void; saveNow: () => Promise<void>; savingNow: boolean; go: (path: string) => void; settings: () => void;
}) {
  const [selection, setSelection] = useState<{ group: EditorGroup; id?: number; focusField?: string }>({ group: "profile" });
  const inspector = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!selection.focusField) return;
    inspector.current?.querySelector<HTMLElement>(
      `[data-resume-field="${CSS.escape(selection.focusField)}"] :is(input, textarea, select)`,
    )?.focus();
  }, [selection]);
  const [drag, setDrag] = useState<DragTarget>();
  const [dropKey, setDropKey] = useState("");
  const [collapsed, setCollapsed] = useState<EditorGroup[]>([]);
  const [panel, setPanel] = useState<"item" | "design">("item");
  const [history, setHistory] = useState<History>({ undo: [], redo: [], last: "" });
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveNow();
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [saveNow]);
  const { group, id } = selection;
  const config = configuration(doc);
  const appearance = classicAppearance(config.appearance);
  const pdf = usePdf(doc, scope, true, guest);
  const [renaming, setRenaming] = useState(false);
  const [pinStatus, setPinStatus] = useState("");
  const list = listEntries(doc.content, group);
  const entry = group === "profile" ? { ...doc.content.personalInfo, contact: undefined } as Entry
    : list.find(item => item.id === id);
  const errors = entry ? itemErrors(group, entry) : {};
  const invalid = Object.keys(errors).length > 0;
  const included = (target: EditorGroup) => isSkill(target) ? config.selectedItems.skills[skillGroup(target)]
    : target === "profile" ? [] : config.selectedItems[target] ?? [];
  const itemOrder = (target: EditorGroup) => isSkill(target) ? config.itemOrder?.skills[skillGroup(target)]
    : target === "profile" ? [] : config.itemOrder?.[target];
  const arranged = (target: EditorGroup) => {
    const order = itemOrder(target) ?? included(target);
    return listEntries(doc.content, target).slice().sort((a, b) => {
      const rank = (entry: Entry) => { const index = order.indexOf(Number(entry.id)); return index < 0 ? Infinity : index; };
      return rank(a) - rank(b);
    });
  };
  const update = (next: ResumeDocument, command = "") => {
    const undo = command && command === history.last ? history.undo : [...history.undo, doc].slice(-50);
    setHistory({ undo, redo: [], last: command });
    save(next);
  };
  const undo = (redo = false) => {
    const stack = redo ? history.redo : history.undo;
    const snapshot = stack.at(-1);
    if (!snapshot) return;
    setHistory(redo ? { undo: [...history.undo, doc], redo: stack.slice(0, -1), last: "" }
      : { undo: stack.slice(0, -1), redo: [...history.redo, doc], last: "" });
    save({ ...snapshot, revision: doc.revision });
  };
  const choose = (group: EditorGroup, id?: number, focusField?: string) => {
    setSelection({ group, id, focusField });
    setPanel("item");
  };
  const changeField = (target: EditorGroup, entryId: number | undefined, field: string, value: string | string[]) => {
    const content = target === "profile" ? { ...doc.content, personalInfo: {
      ...DEFAULT_RESUME.personalInfo!, ...doc.content.personalInfo, [field]: value,
    } } : replaceEntries(doc.content, target, listEntries(doc.content, target).map(item =>
      item.id === entryId ? { ...item, [field]: value } : item));
    const command = `${target}:${entryId}:${field}`;
    const updated = listEntries(content, target).find(entry => entry.id === entryId);
    const previous = listEntries(doc.content, target).find(entry => entry.id === entryId);
    if (entryId !== undefined && updated && included(target).includes(entryId) &&
      (Object.keys(itemErrors(target, updated)).length || (previous && Object.keys(itemErrors(target, previous)).length))) {
      changeSelection(target, included(target).filter(id => id !== entryId), { ...doc, content },
        arranged(target).map(entry => Number(entry.id)), command);
    } else update({ ...doc, content }, command);
  };
  const withConfig = (next: typeof config, current = doc) => ({
    ...current, configs: current.configs.map(item => item.id === next.id ? next : item),
  });
  const changeSelection = (target: EditorGroup, ids: number[], nextDoc = doc, ordering = ids, command = "") => {
    if (target === "profile") return;
    const next = structuredClone(config);
    next.itemOrder ??= structuredClone(DEFAULT_CONFIG.itemOrder!);
    if (isSkill(target)) {
      next.selectedItems.skills[skillGroup(target)] = ids;
      next.itemOrder.skills[skillGroup(target)] = ordering;
    } else {
      next.selectedItems[target] = ids;
      next.itemOrder[target] = ordering;
    }
    update(withConfig(next, nextDoc), command);
  };
  const add = (target: EditorGroup) => {
    const existing = listEntries(doc.content, target);
    const nextId = Math.max(0, ...existing.map(item => Number(item.id))) + 1;
    const next = { ...doc, content: replaceEntries(doc.content, target, [...existing, blankEntry(target, nextId)]) };
    changeSelection(target, included(target), next, [...arranged(target).map(entry => Number(entry.id)), nextId]);
    setCollapsed(groups => groups.filter(group => group !== target));
    choose(target, nextId);
  };
  const toggleInclusion = (target: EditorGroup, item: Entry, enabled: boolean) => {
    const id = Number(item.id);
    if (enabled && Object.keys(itemErrors(target, item)).length) { choose(target, id); return; }
    const ids = included(target).filter(value => value !== id);
    changeSelection(target, enabled ? [...ids, id] : ids, doc, arranged(target).map(entry => Number(entry.id)));
  };
  const order = [...new Set([...config.sectionOrder, ...sections])];
  const reorder = <Item,>(items: Item[], item: Item, target: Item) => {
    const from = items.indexOf(item);
    const to = items.indexOf(target);
    if (from < 0 || to < 0 || from === to) return null;
    const next = items.slice();
    next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
  };
  const reorderEntry = (target: EditorGroup, item: number, destination: number) => {
    const ids = arranged(target).map(entry => Number(entry.id));
    const next = reorder(ids, item, destination);
    if (next) changeSelection(target, included(target), doc, next);
  };
  const moveItem = (direction: number) => {
    if (id === undefined) return;
    const items = arranged(group);
    const target = items[items.findIndex(item => item.id === id) + direction];
    if (target) reorderEntry(group, id, Number(target.id));
  };
  const reorderSection = (section: SectionTypeValue, destination: SectionTypeValue) => {
    const next = reorder(order, section, destination);
    if (next) update(withConfig({ ...config, sectionOrder: next }));
  };
  const moveSection = (section: SectionTypeValue, offset: number) => {
    const destination = order[order.indexOf(section) + offset];
    if (destination) reorderSection(section, destination);
  };
  const dragKey = (target: DragTarget) => target.type === "section" ? target.section : `${target.group}:${target.id}`;
  const handle = (target: DragTarget, title: string) => <span className="drag-handle" title={title} aria-hidden="true" draggable
    onDragStart={event => {
      event.stopPropagation();
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", dragKey(target));
      setDrag(target);
    }}
    onDragEnd={() => { setDrag(undefined); setDropKey(""); }}><GripVertical size={15} /></span>;
  const dropHandlers = (target: DragTarget) => {
    const compatible = drag && drag.type === target.type && (drag.type !== "entry" || target.type !== "entry" || drag.group === target.group);
    return {
      onDragOver(event: DragEvent<HTMLElement>) {
        if (!compatible) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "move";
        setDropKey(dragKey(target));
      },
      onDragLeave(event: DragEvent<HTMLElement>) {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
          setDropKey(key => key === dragKey(target) ? "" : key);
        }
      },
      onDrop(event: DragEvent<HTMLElement>) {
        if (!compatible) return;
        event.preventDefault();
        event.stopPropagation();
        if (drag.type === "section" && target.type === "section") reorderSection(drag.section, target.section);
        if (drag.type === "entry" && target.type === "entry") reorderEntry(target.group, drag.id, target.id);
        setDrag(undefined);
        setDropKey("");
      },
    };
  };
  const changeAppearance = <Key extends Exclude<keyof ResumeAppearance, "theme">>(key: Key, value: ResumeAppearance[Key]) =>
    update(withConfig({ ...config, appearance: { ...appearance, [key]: value } }));
  const sourceOrder = ["profile", "personalInfo", ...order.flatMap(type =>
    type === "skills" ? editorGroups.filter(isSkill) : [type])] as EditorGroup[];
  return <>
    <header className="topbar">
      <Button appearance="subtle" iconBefore={() => <ArrowLeft size={16} />} onClick={() => go("/resumes")}>My resumes</Button>
      <div className="top-actions editor-history">
        <button type="button" aria-label="Undo" disabled={!history.undo.length} onClick={() => undo()}><Undo2 size={17} /></button>
        <button type="button" aria-label="Redo" disabled={!history.redo.length} onClick={() => undo(true)}><Redo2 size={17} /></button>
      </div>
      <button type="button" className="top-title rename-title" aria-label={`Rename ${doc.title}`} onClick={() => setRenaming(true)}>
        <span>{doc.title}</span><Pencil size={14} />
      </button>
      <span className="save-status" role="status">{status}</span>
      <div className="top-actions">
        <Button iconBefore={() => <Settings size={16} />} onClick={settings}>Settings</Button>
        <Button iconBefore={() => <Save size={16} />} isDisabled={savingNow} onClick={() => void saveNow()}>
          {savingNow ? "Saving…" : "Save"}
        </Button>
        <Button appearance="primary" iconBefore={() => <Download size={16} />} isDisabled={!pdf.ready}
          onClick={() => { if (pdf.blob) downloadPdf(pdf.blob, doc.title); }}>Download PDF</Button>
      </div>
    </header>
    {renaming && <RenameDialog title={doc.title} apply={title => update(renameResume(doc, title))} close={() => setRenaming(false)} />}
    <main className="editor">
      <aside className="outline" aria-label="Resume outline">
        <div className="outline-title"><h2>Resume outline</h2></div>
        <div className="outline-groups">
          {sourceOrder.map(target => {
            const section = isSkill(target) ? "skills" : target;
            const sectionTarget: DragTarget | undefined = section === "profile" || section === "personalInfo"
              ? undefined : { type: "section", section };
            const items = arranged(target);
            const expanded = !collapsed.includes(target);
            return <section key={target} className="outline-group">
              <div {...(sectionTarget ? dropHandlers(sectionTarget) : {})}
                className={`outline-heading ${sectionTarget && dropKey === dragKey(sectionTarget) ? "drop-target" : ""}`}>
                {sectionTarget && handle(sectionTarget, `Drag to reorder ${editorLabel(target)}`)}
                {items.length > 0 && <button type="button" className="outline-expand" aria-expanded={expanded}
                  aria-label={`${expanded ? "Collapse" : "Expand"} ${editorLabel(target)}`}
                  onClick={() => setCollapsed(groups => expanded ? [...groups, target] : groups.filter(group => group !== target))}>
                  <ChevronDown size={14} />
                </button>}
                <button type="button" className={`outline-section-label ${group === target && id === undefined ? "is-selected" : ""}`}
                  onClick={() => choose(target)}>{editorLabel(target)}</button>
                {target !== "profile" && <button type="button" aria-label={`Add to ${editorLabel(target)}`}
                  onClick={() => add(target)}><Plus size={15} /></button>}
              </div>
              {expanded && items.map(item => {
                const entry = { type: "entry", group: target, id: Number(item.id) } as const;
                const hasErrors = Object.keys(itemErrors(target, item)).length > 0;
                const enabled = !hasErrors && included(target).includes(entry.id);
                const selected = group === target && id === entry.id;
                return <div key={entry.id} {...dropHandlers(entry)}
                  className={`outline-row ${selected ? "outline-row-selected" : ""} ${dropKey === dragKey(entry) ? "drop-target" : ""}`}>
                  {handle(entry, `Drag to reorder ${entryTitle(item)}`)}
                  <button type="button" className="outline-entry" aria-current={selected ? "true" : undefined}
                    onClick={() => choose(target, entry.id)}>{entryTitle(item)}</button>
                  {hasErrors && <span className="outline-error" title="Needs attention"><CircleAlert size={13} aria-label="Needs attention" /></span>}
                  <input type="checkbox" aria-label={`Include ${entryTitle(item)}`} checked={enabled}
                    onChange={event => toggleInclusion(target, item, event.target.checked)} />
                </div>;
              })}
            </section>;
          })}
        </div>
      </aside>
      <section className="editor-stage" aria-label="Resume editing canvas">
        {pdf.error ? <div className="notice" role="alert">
          {pdf.blob ? "Showing the last successful PDF. " : ""}{pdf.error}
          <Button spacing="compact" onClick={pdf.retry}>Retry</Button>
        </div> : !pdf.ready && <p className="notice" role="status">{pdf.blob ? "Updating PDF…" : "Preparing PDF…"}</p>}
        {pdf.current && <PdfEditor blob={pdf.current.blob} resume={pdf.current.resume} title={doc.title}
          groups={sourceOrder} fields={fields} focusOnDoubleClick={focusOnDoubleClick}
          choose={(target, item, field) => {
            if (item === undefined || listEntries(doc.content, target).some(entry => entry.id === item)) {
              choose(target, item, field);
            }
          }} />}
      </section>
      <aside ref={inspector} className="inspector" aria-label="Resume inspector">
        <div className="inspector-tabs">
          <Button isSelected={panel === "item"} onClick={() => setPanel("item")} iconBefore={() => <Pencil size={15} />}>Details</Button>
          <Button isSelected={panel === "design"} onClick={() => setPanel("design")} iconBefore={() => <Settings size={15} />}>Design</Button>
        </div>
        {panel === "design" ? <>
          <h2>Document style</h2>
          {([
            ["paper", "Page size", { "us-letter": "US Letter", a4: "A4" }],
            ["textSize", "Text size", { small: "Small", regular: "Regular", large: "Large" }],
            ["spacing", "Spacing", { tight: "Tight", regular: "Regular", relaxed: "Relaxed" }],
          ] as const).map(([key, title, options]) => <label className="field" key={key}><span>{title}</span>
            <select value={appearance[key]} onChange={event => changeAppearance(key, event.target.value as ResumeAppearance[typeof key])}>
              {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </label>)}
          <h2>Resume details</h2>
          <Button iconBefore={() => <Pencil size={14} />} onClick={() => setRenaming(true)}>Rename resume</Button>
          <label className="field"><span>Library description</span><textarea value={doc.content.description}
            onChange={event => update({ ...doc, content: { ...doc.content, description: event.target.value } }, "description")} /></label>
          {!guest && <>
            <Button isDisabled={!pdf.ready} onClick={() => {
              if (!pdf.blob) return;
              void pin(scope, doc.id, pdf.signature, pdf.blob)
                .then(() => { setPinStatus("Available offline on this device."); void navigator.storage?.persist?.(); })
                .catch(() => setPinStatus("Could not save this PDF for offline use."));
            }}>Make available offline</Button>
            {pinStatus && <p role="status">{pinStatus}</p>}
          </>}
        </> : <>
          <div className="details-heading">
            {id !== undefined && entry && <p>{editorLabel(group)}</p>}
            <h2>{id !== undefined && entry ? entryTitle(entry) : editorLabel(group)}</h2>
          </div>
          {entry ? <>
            {id !== undefined && <div className="details-state">
              <span className={`item-state ${!invalid && included(group).includes(id) ? "item-state-included" : ""}`}>
                {!invalid && included(group).includes(id) ? "Included" : "Draft"}
              </span>
              <label className="check"><input type="checkbox" checked={!invalid && included(group).includes(id)}
                disabled={invalid} aria-describedby={invalid ? "item-validation" : undefined}
                onChange={event => toggleInclusion(group, entry, event.target.checked)} /> Include in PDF</label>
            </div>}
            {invalid && <div className="item-validation" id="item-validation" role="status">
              <CircleAlert size={17} />
              <div><strong>{id === undefined ? "Profile needs attention" : "This item needs attention"}</strong>
                <p>{id === undefined ? "Fix the highlighted fields to show your profile in the PDF." : "Fix the highlighted fields before including this item in the PDF."}</p>
              </div>
            </div>}
            {(fields[group] ?? ["name"]).map(field => <Field key={field} field={field} value={entry[field]} error={errors[field]}
              onChange={value => changeField(group, id, field, value)} />)}
            {id !== undefined && <>
              <div className="item-actions">
                <button type="button" aria-label="Move entry up" onClick={() => moveItem(-1)}><ArrowUp size={16} /></button>
                <button type="button" aria-label="Move entry down" onClick={() => moveItem(1)}><ArrowDown size={16} /></button>
                <Button appearance="subtle" onClick={() => {
                  if (!window.confirm("Delete this entry from all versions?")) return;
                  const configs = doc.configs.map(version => {
                    const next = structuredClone(version);
                    if (isSkill(group)) {
                      const key = skillGroup(group);
                      next.selectedItems.skills[key] = next.selectedItems.skills[key].filter(item => item !== id);
                      if (next.itemOrder) next.itemOrder.skills[key] = next.itemOrder.skills[key].filter(item => item !== id);
                    } else if (group !== "profile") {
                      next.selectedItems[group] = next.selectedItems[group].filter(item => item !== id);
                      if (next.itemOrder) next.itemOrder[group] = next.itemOrder[group].filter(item => item !== id);
                    }
                    return next;
                  });
                  update({ ...doc, configs, content: replaceEntries(doc.content, group, list.filter(item => item.id !== id)) });
                  choose(group);
                }}>Delete entry</Button>
              </div>
            </>}
          </> : <>
            <Button iconBefore={() => <Plus size={16} />} onClick={() => add(group)}>Add entry</Button>
            {(isSkill(group) || sections.includes(group as SectionTypeValue)) && <div className="item-actions">
              <button type="button" aria-label="Move section up" onClick={() => moveSection(isSkill(group) ? "skills" : group as SectionTypeValue, -1)}><ArrowUp size={16} /></button>
              <button type="button" aria-label="Move section down" onClick={() => moveSection(isSkill(group) ? "skills" : group as SectionTypeValue, 1)}><ArrowDown size={16} /></button>
            </div>}
          </>}
        </>}
      </aside>
    </main>
  </>;
}
