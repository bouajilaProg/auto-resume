import type { Resume } from "bouajila-resume-generator/types";
import { entryTitle, listEntries, type EditorGroup, type Entry } from "./model";

export type PdfField = { group: EditorGroup; id?: number; field?: string };
type FieldText = PdfField & { text: string; title: string; href?: string };
type Span = { text: string; start: number; element: HTMLElement };

const sectionGroups: Record<string, EditorGroup[]> = {
  PROFILE: ["profile"], EXPERIENCE: ["work_experience"], EDUCATION: ["education"], PROJECTS: ["project"],
  SKILLS: ["skill:languages", "skill:technologies", "skill:softSkills"], CERTIFICATIONS: ["certification"],
  EXTRACURRICULARS: ["extracurricular"], "SPOKEN LANGUAGES": ["languages"], HOBBIES: ["hobbies"],
};

const groupsFor = (text: string) => Object.hasOwn(sectionGroups, text) ? sectionGroups[text] : undefined;
const skillHeadings = new Map<string, EditorGroup>([
  ["Languages", "skill:languages"], ["Technologies", "skill:technologies"], ["Soft Skills", "skill:softSkills"],
]);

const normalize = (value: string) => value.normalize("NFKC").replace(/\s+/gu, " ").trim();
const word = (value?: string) => Boolean(value && /[\p{L}\p{N}_]/u.test(value));

function contactUrl(type: Entry[string], value: string) {
  if (type === "Website" || type === "GitHub" || type === "LinkedIn") {
    if (/^https?:\/\//i.test(value)) return value;
    if (type === "Website" || /^(www\.)?(github\.com|linkedin\.com)\//i.test(value)) return `https://${value}`;
    const domain = type === "GitHub" ? "github.com/" : "linkedin.com/in/";
    return `https://${domain}${value.replace(/^@/, "")}`;
  }
}

export function pdfFields(resume: Resume, groups: EditorGroup[], fields: Partial<Record<EditorGroup, string[]>>) {
  const result: FieldText[] = [];
  for (const group of groups) {
    const entries = group === "profile" && resume.personalInfo
      ? [{ ...resume.personalInfo, contact: undefined } as Entry] : listEntries(resume, group);
    for (const entry of entries) {
      const title = normalize(entryTitle(entry));
      const id = typeof entry.id === "number" ? entry.id : undefined;
      for (const field of fields[group] ?? ["name"]) {
        if (field === "type" || field === "degreeType") continue;
        const value = entry[field];
        const values = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
        for (const raw of values) {
          const text = normalize(raw);
          if (!text) continue;
          const href = field === "projectLink" ? text : field === "value" ? contactUrl(entry.type, text) : undefined;
          const alternatives = new Set([text]);
          if (href) {
            try {
              const url = new URL(href);
              alternatives.add(url.hostname);
              alternatives.add(href.replace(/^https?:\/\//i, ""));
              alternatives.add(url.href);
            } catch { /* Keep the original field text. */ }
          }
          if (["tools", "keywords", "keySkills"].includes(field)) {
            for (const tag of text.split(",")) if (tag.trim()) alternatives.add(tag.trim());
          }
          for (const candidate of alternatives) result.push({ group, id, field, title, text: candidate, href });
        }
      }
    }
  }
  return result;
}

function occurrences(source: string, text: string) {
  const starts: number[] = [];
  for (let index = source.indexOf(text); index !== -1; index = source.indexOf(text, index + 1)) {
    const end = index + text.length;
    if ((!word(text[0]) || !word(source[index - 1])) && (!word(text.at(-1)) || !word(source[end]))) starts.push(index);
  }
  return starts;
}

export function fieldInPdfText(
  fields: FieldText[], text: string, start: number, end: number, caret: number | undefined, groups?: EditorGroup[],
): PdfField | undefined {
  const matches = fields.filter(field => !groups || groups.includes(field.group)).flatMap(field =>
    occurrences(text, field.text).filter(index => index < end && index + field.text.length > start).map(index => {
      const title = occurrences(text, field.title).filter(pos => pos <= index).at(-1) ?? -1;
      const length = field.text.length;
      const distance = caret === undefined ? 0 : Math.max(index - caret, caret - index - length + 1, 0);
      return { field, title, length, distance };
    }));
  matches.sort((a, b) => a.distance - b.distance || b.length - a.length || b.title - a.title);
  const best = matches[0];
  if (!best) return;
  const ambiguous = matches.filter(match =>
    match.distance === best.distance && match.length === best.length && match.title === best.title);
  if (ambiguous.every(match => match.field.group === best.field.group && match.field.id === best.field.id &&
    match.field.field === best.field.field)) return best.field;

  // An entry can repeat the same value on both sides of a date range.
  if (caret !== undefined && ambiguous.every(({ field }) => field.group === best.field.group &&
    field.id === best.field.id && (field.field === "startDate" || field.field === "endDate"))) {
    const date = best.field.text;
    for (const separator of [" - ", " – ", " — "]) {
      const pair = `${date}${separator}${date}`;
      const range = occurrences(text, pair).find(index => index <= caret && caret < index + pair.length);
      if (range !== undefined) {
        return { ...best.field, field: caret < range + pair.length / 2 ? "startDate" : "endDate" };
      }
    }
  }

  if (ambiguous.every(({ field }) => field.group === best.field.group && field.title === best.field.title)) {
    const ids = [...new Set(fields.filter(field => field.group === best.field.group && field.title === best.field.title)
      .map(field => field.id))];
    const titles = occurrences(text, best.field.title);
    // Repeated titles can be paired by document order when every occurrence is on this page.
    if (ids.length === titles.length) {
      const id = ids[titles.indexOf(best.title)];
      const entry = ambiguous.filter(({ field }) => field.id === id);
      if (entry.length && entry.every(({ field }) => field.field === entry[0].field.field)) return entry[0].field;
    }
  }
  if (ambiguous.every(({ field }) => field.group === best.field.group && field.id === best.field.id)) {
    return { group: best.field.group, id: best.field.id };
  }
}

function sameUrl(a?: string, b?: string) {
  try { return Boolean(a && b && new URL(a).href === new URL(b).href); }
  catch { return false; }
}

export function pdfFieldAt(fields: FieldText[], target: Element, x: number, y: number): PdfField | undefined {
  const link = target.closest<HTMLAnchorElement>(".annotationLayer a[href]");
  const element = target.closest<HTMLElement>(".textLayer span")
    ?? document.elementsFromPoint(x, y).find((node): node is HTMLElement =>
      node instanceof HTMLElement && node.matches(".textLayer span"));
  const page = (element ?? link)?.closest(".page");
  if (!page) return;
  const layer = page.querySelector(".textLayer");
  if (!layer) return;

  let source = "";
  const spans: Span[] = [];
  for (const span of layer.querySelectorAll<HTMLElement>("span")) {
    if (span.querySelector("span")) continue;
    const text = normalize(span.textContent ?? "");
    if (!text) continue;
    if (source) source += " ";
    spans.push({ text, start: source.length, element: span });
    source += text;
  }
  const hit = spans.find(span => span.element === element);
  const section = hit && spans.findLast(span => span.start <= hit.start && groupsFor(span.text));
  let groups = section && groupsFor(section.text);
  const sectionHeading = hit && groupsFor(hit.text);
  if (sectionHeading) return { group: sectionHeading[0] };
  if (hit && section?.text === "SKILLS") {
    const heading = spans.findLast(span => span.start >= section.start && span.start <= hit.start && skillHeadings.has(span.text));
    const skill = heading && skillHeadings.get(heading.text);
    if (skill) {
      if (heading === hit) return { group: skill };
      groups = [skill];
    }
  }

  const links = link && fields.filter(field => sameUrl(field.href, link.href));
  if (links?.length && links.every(field => field.group === links[0].group && field.id === links[0].id)) return links[0];
  if (!hit) return;
  const range = document.caretRangeFromPoint?.(x, y);
  const caret = document.caretPositionFromPoint?.(x, y);
  const node = caret?.offsetNode ?? range?.startContainer;
  const offset = caret?.offset ?? range?.startOffset ?? 0;
  const point = node?.nodeType === Node.TEXT_NODE && hit.element.contains(node)
    ? hit.start + Math.min(hit.text.length - 1, (node.textContent ?? "").slice(0, offset).normalize("NFKC").replace(/\s+/gu, " ").trimStart().length)
    : undefined;
  const candidates = links?.length ? links : fields;
  const sectionStart = section?.start ?? 0;
  const sectionEnd = spans.find(span => span.start > hit.start && groupsFor(span.text))?.start;
  return fieldInPdfText(candidates, source.slice(sectionStart, sectionEnd), hit.start - sectionStart,
    hit.start + hit.text.length - sectionStart, point === undefined ? undefined : point - sectionStart, groups);
}
