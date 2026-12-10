import { useEffect, useRef, useState } from "react";
import type { CSSProperties, DragEvent, ReactNode } from "react";
import Button from "@atlaskit/button/default/button";
import Textfield from "@atlaskit/textfield";
import IconButton from "@atlaskit/button/icon/button";
import ChevronDown from "@atlaskit/icon/core/chevron-down";
import ChevronRight from "@atlaskit/icon/core/chevron-right";
import CircleAlert from "@atlaskit/icon/core/status-error";
import Download from "@atlaskit/icon/core/download";
import GripVertical from "@atlaskit/icon/core/drag-handle-vertical";
import Pencil from "@atlaskit/icon/core/edit";
import Plus from "@atlaskit/icon/core/add";
import Redo2 from "@atlaskit/icon/core/redo";
import MoreIcon from "@atlaskit/icon/core/show-more-horizontal";
import PanelLeft from "@atlaskit/icon/core/panel-left";
import PanelRight from "@atlaskit/icon/core/panel-right";
import { DropdownItem, DropdownItemGroup } from "@atlaskit/dropdown-menu";
import { DropdownMenu } from "@atlaskit/dropdown-menu/dropdown-menu";
import CheckMark from "@atlaskit/icon/core/check-mark";
import Settings from "@atlaskit/icon/core/settings";
import Undo2 from "@atlaskit/icon/core/undo";
import FileIcon from "@atlaskit/icon/core/file";
import PersonIcon from "@atlaskit/icon/core/person";
import BriefcaseIcon from "@atlaskit/icon/core/briefcase";
import CodeIcon from "@atlaskit/icon/core/angle-brackets";
import EmailIcon from "@atlaskit/icon/core/email";
import PhoneIcon from "@atlaskit/icon/core/phone";
import LinkIcon from "@atlaskit/icon/core/link";
import GlobeIcon from "@atlaskit/icon/core/globe";
import BookIcon from "@atlaskit/icon/core/book-with-bookmark";
import CalendarIcon from "@atlaskit/icon/core/calendar";
import CheckCircleIcon from "@atlaskit/icon/core/check-circle";
import HeartIcon from "@atlaskit/icon/core/heart";
import PeopleIcon from "@atlaskit/icon/core/people-group";
import ProjectIcon from "@atlaskit/icon/core/project";
import ToolsIcon from "@atlaskit/icon/core/tools";
import AppsIcon from "@atlaskit/icon/core/apps";
import Tabs, { Tab, TabList, TabPanel } from "@atlaskit/tabs";
import TextArea from "@atlaskit/textarea";
import { Checkbox } from "@atlaskit/checkbox";
import { ButtonItem, MenuGroup } from "@atlaskit/menu";
import SectionMessage from "@atlaskit/section-message";
import Spinner from "@atlaskit/spinner";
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
import { PanelResize } from "./panel-resize";
import { DateField } from "./date-field";
import { HighlightsField } from "./highlights-field";
import { EditorHelp } from "./editor-help";
import { ActionMenu, Choice, PropertyField, useConfirmation } from "./ui";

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
const longFields = ["summary", "description"];
const sectionIcons: Record<EditorGroup, typeof FileIcon> = {
  profile: PersonIcon,
  personalInfo: EmailIcon,
  work_experience: BriefcaseIcon,
  education: BookIcon,
  project: ProjectIcon,
  certification: CheckCircleIcon,
  extracurricular: CalendarIcon,
  hobbies: HeartIcon,
  languages: GlobeIcon,
  "skill:languages": CodeIcon,
  "skill:technologies": ToolsIcon,
  "skill:softSkills": PeopleIcon,
};
type DragTarget = { type: "skill"; group: EditorGroup } | { type: "section"; section: SectionTypeValue } | { type: "entry"; group: EditorGroup; id: number };

function Field({ field, value, error, blankIsOngoing, onChange }: { field: string; value: Entry[string]; error?: string; blankIsOngoing?: boolean; onChange: (value: string | string[]) => void }) {
  if (field === "highlights") {
    return <HighlightsField value={Array.isArray(value) ? value : []} error={error} onChange={onChange} />;
  }
  const options = field === "type" ? CONTACT_TYPES : field === "degreeType" ? ["BS", "MS", "PhD"]
    : field === "proficiency" ? PROFICIENCY_LEVELS : undefined;
  const text = Array.isArray(value) ? value.join("\n") : String(value ?? "");
  if (["startDate", "endDate", "issueDate"].includes(field)) {
    return <DateField field={field} label={label(field)} value={text} error={error} blankIsOngoing={blankIsOngoing} onChange={onChange} />;
  }
  return <div className="item-field" data-resume-field={field}>
    <PropertyField name={field} label={label(field)} error={error}>{validation =>
    options ? <Choice {...validation} value={text} onChange={onChange} options={options.map(value => ({ value, label: value }))} />
    : longFields.includes(field) ? <TextArea {...validation} isInvalid={Boolean(error)} value={text} minimumRows={3}
      onChange={event => onChange(event.target.value)} />
      : <Textfield {...validation} isInvalid={Boolean(error)} value={text} type="text" onChange={event => onChange(event.currentTarget.value)} />
    }</PropertyField></div>;
}

function OutlineToggle({ expanded, label, toggle }: { expanded: boolean; label: string; toggle: () => void }) {
  const Chevron = expanded ? ChevronDown : ChevronRight;
  return <button type="button" className="outline-toggle" aria-expanded={expanded}
    aria-label={`${expanded ? "Collapse" : "Expand"} ${label}`} onClick={toggle}>
    <Chevron label="" size="small" />
  </button>;
}

type History = { undo: ResumeDocument[]; redo: ResumeDocument[]; last: string };
export function Editor({ doc, scope, guest, focusOnDoubleClick, status, saveToAccount, save, saveNow, savingNow, fileMenu, settings }: {
  doc: ResumeDocument; scope: string; guest: boolean; focusOnDoubleClick: boolean; status: string; saveToAccount: boolean;
  save: (doc: ResumeDocument) => void; saveNow: () => Promise<void>; savingNow: boolean; fileMenu: ReactNode; settings: () => void;
}) {
  const confirm = useConfirmation();
  const [selection, setSelection] = useState<{ group: EditorGroup; id?: number; focusField?: string }>({ group: "profile" });
  const inspector = useRef<HTMLElement>(null);
  const [outlineWidth, setOutlineWidth] = useState(240);
  const [inspectorWidth, setInspectorWidth] = useState(320);
  const [outlineHidden, setOutlineHidden] = useState(false);
  const [inspectorHidden, setInspectorHidden] = useState(false);
  const [workspaceWidth, setWorkspaceWidth] = useState(() => document.documentElement.clientWidth);
  const workspace = useRef<HTMLElement>(null);
  useEffect(() => {
    const editor = workspace.current;
    if (!editor) return;
    const observer = new ResizeObserver(() => setWorkspaceWidth(editor.clientWidth));
    observer.observe(editor);
    return () => observer.disconnect();
  }, []);
  const outlineMax = Math.max(184, Math.min(400, Math.floor(workspaceWidth * 0.30)));
  const inspectorMax = Math.max(248, Math.min(480, Math.floor(workspaceWidth * 0.35)));
  const leftWidth = Math.min(outlineWidth, outlineMax);
  const rightWidth = Math.min(inspectorWidth, inspectorMax);
  const compactDownload = rightWidth < 288;
  const saveLabel = saveToAccount ? "Save to account" : "Save";
  const layout = {
    "--outline-width": outlineHidden ? "0px" : `${leftWidth}px`,
    "--inspector-width": inspectorHidden ? "0px" : `${rightWidth}px`,
  } as CSSProperties;
  useEffect(() => {
    if (!selection.focusField) return;
    inspector.current?.querySelector<HTMLElement>(
      `[data-resume-field="${CSS.escape(selection.focusField)}"] :is(input, textarea, select)`,
    )?.focus();
  }, [selection, inspectorHidden]);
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
    if (focusField) setInspectorHidden(false);
    setPanel("item");
  };
  const deleteEntry = async (target: EditorGroup, entryId: number) => {
    if (!await confirm("Delete this entry from all versions?")) return;
    const configs = doc.configs.map(version => {
      const next = structuredClone(version);
      if (isSkill(target)) {
        const key = skillGroup(target);
        next.selectedItems.skills[key] = next.selectedItems.skills[key].filter(item => item !== entryId);
        if (next.itemOrder) next.itemOrder.skills[key] = next.itemOrder.skills[key].filter(item => item !== entryId);
      } else if (target !== "profile") {
        next.selectedItems[target] = next.selectedItems[target].filter(item => item !== entryId);
        if (next.itemOrder) next.itemOrder[target] = next.itemOrder[target].filter(item => item !== entryId);
      }
      return next;
    });
    update({ ...doc, configs, content: replaceEntries(doc.content, target, listEntries(doc.content, target).filter(item => item.id !== entryId)) });
    choose(target);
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
  const reorderSection = (section: SectionTypeValue, destination: SectionTypeValue) => {
    const next = reorder(order, section, destination);
    if (next) update(withConfig({ ...config, sectionOrder: next }));
  };
  const skillOrder = [...new Set([...(config.skillOrder ?? []).map(key => `skill:${key}` as EditorGroup), ...editorGroups.filter(isSkill)])];
  const [skillsCollapsed, setSkillsCollapsed] = useState(false);
  const dragKey = (target: DragTarget) => target.type === "section" ? target.section
    : target.type === "skill" ? target.group : `${target.group}:${target.id}`;
  const handle = (target: DragTarget, title: string) => <span className="drag-handle" title={title} aria-hidden="true" draggable
    onDragStart={event => {
      event.stopPropagation();
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", dragKey(target));
      setDrag(target);
    }}
    onDragEnd={() => { setDrag(undefined); setDropKey(""); }}><GripVertical label="" size="small" /></span>;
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
        if (drag.type === "skill" && target.type === "skill") {
          const next = reorder(skillOrder, drag.group, target.group);
          if (next) update(withConfig({ ...config, skillOrder: next.filter(isSkill).map(skillGroup) }));
        }
        setDrag(undefined);
        setDropKey("");
      },
    };
  };
  const changeAppearance = <Key extends Exclude<keyof ResumeAppearance, "theme">>(key: Key, value: ResumeAppearance[Key]) =>
    update(withConfig({ ...config, appearance: { ...appearance, [key]: value } }));
  const sourceOrder = ["profile", "personalInfo", ...order.flatMap(type =>
    type === "skills" ? skillOrder : [type])] as EditorGroup[];
  const savePdf = () => { if (pdf.blob) downloadPdf(pdf.blob, doc.title); };
  return <>
    <header className="topbar editor-topbar">
      <nav className="editor-navigation" aria-label="Document navigation">
        {fileMenu}
        <IconButton appearance="subtle" label={outlineHidden ? "Show content" : "Hide content"} icon={PanelLeft}
          aria-controls="editor-outline" aria-expanded={!outlineHidden}
          onClick={() => setOutlineHidden(hidden => !hidden)} />
        <span className="toolbar-divider" aria-hidden="true" />
        <div className="editor-history" role="group" aria-label="Edit history">
          <IconButton appearance="subtle" label="Undo" isDisabled={!history.undo.length} onClick={() => undo()} icon={Undo2} />
          <IconButton appearance="subtle" label="Redo" isDisabled={!history.redo.length} onClick={() => undo(true)} icon={Redo2} />
        </div>
      </nav>
        <div className="document-title">
          <Button appearance="subtle" iconAfter={ChevronDown} aria-label={`Rename ${doc.title}`} aria-haspopup="dialog"
            onClick={() => setRenaming(true)}><span title={doc.title}>{doc.title}</span></Button>
        </div>
      <div className="editor-actions" role="group" aria-label="Document actions" style={{ width: rightWidth }}>
        <span className="save-status" role="status">
          {status && <>{status === "Saved" && <CheckMark label="" size="small" />}{status}</>}
        </span>
        {status && <span className="toolbar-divider" aria-hidden="true" />}
        <IconButton appearance="subtle" label={inspectorHidden ? "Show inspector" : "Hide inspector"} icon={PanelRight}
          aria-controls="editor-inspector" aria-expanded={!inspectorHidden}
          onClick={() => setInspectorHidden(hidden => !hidden)} />
        <IconButton appearance="subtle" label="Settings" onClick={settings} icon={Settings} />
        <EditorHelp focusOnDoubleClick={focusOnDoubleClick} />
        <Button aria-label={savingNow ? "Saving…" : saveLabel}
          isDisabled={savingNow} isLoading={savingNow} onClick={() => void saveNow()}>
          <span title={saveLabel}>{savingNow ? "Saving…" : rightWidth >= 336 ? saveLabel : "Save"}</span>
        </Button>
        {compactDownload
          ? <IconButton appearance="primary" icon={Download} label="Download PDF" isDisabled={!pdf.ready} onClick={savePdf} />
          : <Button appearance="primary" iconBefore={Download} isDisabled={!pdf.ready} onClick={savePdf}>Download PDF</Button>}
      </div>
    </header>
    {renaming && <RenameDialog title={doc.title} apply={title => update(renameResume(doc, title))} close={() => setRenaming(false)} />}
    <main ref={workspace} className="editor" style={layout}>
      {!outlineHidden && <PanelResize side="left" label="Resize content" panelId="editor-outline"
        width={leftWidth} min={184} max={outlineMax} onResize={setOutlineWidth} />}
      {!inspectorHidden && <PanelResize side="right" label="Resize inspector" panelId="editor-inspector"
        width={rightWidth} min={248} max={inspectorMax} onResize={setInspectorWidth} />}
      <aside id="editor-outline" className="outline" aria-label="Resume outline" hidden={outlineHidden}>
        <div className="outline-toolbar">
          <h2>Content</h2>
          <DropdownMenu placement="bottom-end" spacing="compact"
            trigger={({ triggerRef, ...props }) => <IconButton {...props} ref={triggerRef}
              appearance="subtle" label="Content options" icon={MoreIcon} />}>
            <DropdownItemGroup>
              <DropdownItem onClick={() => {
                setCollapsed(editorGroups.filter(target => target !== "profile"));
                setSkillsCollapsed(true);
              }}>Collapse all</DropdownItem>
              <DropdownItem onClick={() => {
                setCollapsed([]);
                setSkillsCollapsed(false);
              }}>Expand all</DropdownItem>
            </DropdownItemGroup>
          </DropdownMenu>
        </div>
        <MenuGroup spacing="compact">
          {(() => {
            const renderGroup = (target: EditorGroup) => {
            const sectionTarget: DragTarget | undefined = isSkill(target) ? { type: "skill", group: target }
              : target === "profile" || target === "personalInfo" ? undefined : { type: "section", section: target };
            const items = arranged(target);
            const expanded = !collapsed.includes(target);
            const SectionIcon = sectionIcons[target];
            return <section key={target} className="outline-group">
              <div {...(sectionTarget ? dropHandlers(sectionTarget) : {})}
                className={`outline-heading ${group === target && id === undefined ? "outline-selected" : ""} ${sectionTarget && dropKey === dragKey(sectionTarget) ? "drop-target" : ""}`}>
                {sectionTarget && handle(sectionTarget, `Drag to reorder ${editorLabel(target)}`)}
                {target !== "profile" && <OutlineToggle expanded={expanded} label={editorLabel(target)}
                  toggle={() => setCollapsed(groups => expanded ? [...groups, target] : groups.filter(group => group !== target))} />}
                <div className="outline-section-label"><ButtonItem iconBefore={<SectionIcon label="" size="small" />}
                  aria-current={group === target && id === undefined ? "true" : undefined}
                  onClick={() => {
                    if (!expanded) setCollapsed(groups => groups.filter(group => group !== target));
                    choose(target);
                  }}>{editorLabel(target)}</ButtonItem></div>
                {target !== "profile" && <IconButton appearance="subtle" spacing="compact" label={`Add to ${editorLabel(target)}`}
                  onClick={() => add(target)} icon={Plus} />}
              </div>
              {expanded && items.map(item => {
                const entry = { type: "entry", group: target, id: Number(item.id) } as const;
                const hasErrors = Object.keys(itemErrors(target, item)).length > 0;
                const enabled = !hasErrors && included(target).includes(entry.id);
                const selected = group === target && id === entry.id;
                const ContactIcon = item.type === "Website" ? GlobeIcon : item.type === "Phone" ? PhoneIcon : item.type === "Email" ? EmailIcon : LinkIcon;
                return <div key={entry.id} {...dropHandlers(entry)}
                  className={`outline-row ${selected ? "outline-selected" : ""} ${dropKey === dragKey(entry) ? "drop-target" : ""}`}>
                  {handle(entry, `Drag to reorder ${entryTitle(item)}`)}
                  <ActionMenu label={`Actions for ${entryTitle(item)}`} actions={[{ label: "Delete entry", destructive: true, run: () => { void deleteEntry(target, entry.id); } }]}>
                    <ButtonItem iconBefore={target === "personalInfo" ? <ContactIcon label="" size="small" /> : <FileIcon label="" size="small" />} aria-current={selected ? "true" : undefined} onClick={() => choose(target, entry.id)}>{entryTitle(item)}</ButtonItem>
                  </ActionMenu>
                  {hasErrors ? <span className="outline-error"><CircleAlert size="small" label="Needs attention" /></span> : <Checkbox label="" aria-label={`Include ${entryTitle(item)}`} isChecked={enabled}
                    onChange={event => toggleInclusion(target, item, event.target.checked)} />}
                </div>;
              })}
            </section>;
            };
            const skillsTarget: DragTarget = { type: "section", section: "skills" };
            return [renderGroup("profile"), renderGroup("personalInfo"), ...order.map(target => target === "skills"
              ? <section key="skills" className="outline-group">
                <div {...dropHandlers(skillsTarget)} className={`outline-heading ${dropKey === "skills" ? "drop-target" : ""}`}>
                  {handle(skillsTarget, "Drag to reorder Skills")}
                  <OutlineToggle expanded={!skillsCollapsed} label="Skills" toggle={() => setSkillsCollapsed(value => !value)} />
                  <div className="outline-section-label"><ButtonItem iconBefore={<AppsIcon label="" size="small" />} aria-expanded={!skillsCollapsed}
                    onClick={() => setSkillsCollapsed(false)}>Skills</ButtonItem></div>
                </div>
                {!skillsCollapsed && <div className="skill-groups">{skillOrder.map(renderGroup)}</div>}
              </section> : renderGroup(target))];
          })()}
        </MenuGroup>
      </aside>
      <section className="editor-stage" aria-label="Resume editing canvas">
        {pdf.error ? <div className="notice" role="alert"><SectionMessage appearance="error">
          {pdf.blob ? "Showing the last successful PDF. " : ""}{pdf.error}
          <Button spacing="compact" onClick={pdf.retry}>Retry</Button>
        </SectionMessage></div> : !pdf.ready && <p className="notice" role="status"><Spinner size="small" label="Rendering PDF" />{pdf.blob ? "Updating PDF…" : "Preparing PDF…"}</p>}
        {pdf.current && <PdfEditor blob={pdf.current.blob} resume={pdf.current.resume} title={doc.title}
          groups={sourceOrder} fields={fields} focusOnDoubleClick={focusOnDoubleClick}
          choose={(target, item, field) => {
            if (item === undefined || listEntries(doc.content, target).some(entry => entry.id === item)) {
              choose(target, item, field);
            }
          }} />}
      </section>
      <aside id="editor-inspector" ref={inspector} className="inspector" aria-label="Resume inspector" hidden={inspectorHidden}>
        <Tabs id="inspector" selected={panel === "item" ? 0 : 1} onChange={index => setPanel(index === 0 ? "item" : "design")}>
          <div className="inspector-toolbar">
            <TabList><Tab>Details</Tab><Tab>Design</Tab></TabList>
          </div>
          <TabPanel><div className="inspector-content">
          <div className="details-heading">
            {id !== undefined && entry && <p>{editorLabel(group)}</p>}
            <h2>{id !== undefined && entry ? entryTitle(entry) : editorLabel(group)}</h2>
          </div>
          {entry ? <>
            {id !== undefined && !invalid && <div className="details-state">
              <Checkbox label="Include in PDF" isChecked={!invalid && included(group).includes(id)}
                isDisabled={invalid} aria-describedby={invalid ? "item-validation" : undefined}
                onChange={event => toggleInclusion(group, entry, event.target.checked)} />
            </div>}
            {invalid && <div className="item-validation" id="item-validation" role="status"><SectionMessage appearance="error">
              <div><strong>{id === undefined ? "Profile needs attention" : "This item needs attention"}</strong>
                <p>{id === undefined ? "Fix the highlighted fields to show your profile in the PDF." : "Fix the highlighted fields before including this item in the PDF."}</p>
              </div>
            </SectionMessage></div>}
            <div className="property-fields">{(fields[group] ?? ["name"]).map(field => <Field key={`${group}:${id}:${field}`} field={field} value={entry[field]} error={errors[field]} blankIsOngoing={group === "extracurricular"}
              onChange={value => changeField(group, id, field, value)} />)}</div>
          </> : <>
            <Button iconBefore={Plus} onClick={() => add(group)}>Add entry</Button>
            <div className="section-entries">{arranged(group).map(item =>
              <ButtonItem key={Number(item.id)} onClick={() => choose(group, Number(item.id))}>{entryTitle(item)}</ButtonItem>
            )}</div>
          </>}
          </div></TabPanel>
          <TabPanel><div className="inspector-content">
            <h2>Document style</h2>
            {([
              ["paper", "Page size", { "us-letter": "US Letter", a4: "A4" }],
              ["textSize", "Text size", { small: "Small", regular: "Regular", large: "Large" }],
              ["spacing", "Spacing", { tight: "Tight", regular: "Regular", relaxed: "Relaxed" }],
            ] as const).map(([key, title, options]) => <PropertyField key={key} name={key} label={title}>{props =>
              <Choice {...props} value={appearance[key]} onChange={value => changeAppearance(key, value as ResumeAppearance[typeof key])}
                options={Object.entries(options).map(([value, label]) => ({ value, label }))} />
            }</PropertyField>)}
            <h2>Resume details</h2>
            <Button iconBefore={Pencil} onClick={() => setRenaming(true)}>Rename resume</Button>
            <PropertyField label="Library description" name="description">{props => <TextArea {...props} value={doc.content.description}
              onChange={event => update({ ...doc, content: { ...doc.content, description: event.target.value } }, "description")} />}</PropertyField>
            {!guest && <>
              <Button isDisabled={!pdf.ready} onClick={() => {
                if (!pdf.blob) return;
                void pin(scope, doc.id, pdf.signature, pdf.blob)
                  .then(() => { setPinStatus("Available offline on this device."); void navigator.storage?.persist?.(); })
                  .catch(() => setPinStatus("Could not save this PDF for offline use."));
              }}>Make available offline</Button>
              {pinStatus && <p role="status">{pinStatus}</p>}
            </>}
          </div></TabPanel>
        </Tabs>
      </aside>
    </main>
  </>;
}
