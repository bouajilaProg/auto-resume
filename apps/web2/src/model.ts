import { DEFAULT_CONFIG } from "@autoresume/domain/config";
import { DEFAULT_RESUME, SECTION_DEFAULTS } from "@autoresume/domain/defaults";
import type { ResumeDocument } from "@autoresume/domain/resumeRepository";
import { normalizeResume, normalizeResumeUrl } from "@autoresume/domain/normalizeResume";
import {
  ResumeAppearanceSchema, PersonalInfoSchema, ContactSchema, EducationItemSchema, WorkExperienceSchema, ProjectSchema,
  SkillItemSchema, CertificationSchema, ExtraCurricularActivitySchema, LanguageSchema, HobbySchema,
} from "bouajila-resume-generator/types";
import type { Resume, ResumeAppearance, ResumeSection, SectionTypeValue } from "bouajila-resume-generator/types";

export const labels: Record<SectionTypeValue, string> = {
  work_experience: "Experience", education: "Education", project: "Projects", skills: "Skills",
  certification: "Certifications", extracurricular: "Activities", languages: "Languages", hobbies: "Interests",
};
export const skillGroups = { languages: "Languages", technologies: "Technical skills", softSkills: "Soft skills" } as const;
export type SkillGroup = keyof typeof skillGroups;
export type Group = "profile" | "personalInfo" | SectionTypeValue | SkillGroup;
type Value = string | number | string[] | undefined;
export type Entry = Record<string, Value>;
export const groupLabel = (group: Group) => group === "profile" ? "Profile" : group === "personalInfo" ? "Contact details"
  : group in skillGroups && group !== "languages" ? skillGroups[group as SkillGroup] : labels[group as SectionTypeValue];
export const configuration = (doc: ResumeDocument) => doc.configs.find(config => config.id === doc.activeConfigId) ?? doc.configs[0] ?? DEFAULT_CONFIG;
export const sections = Object.keys(labels) as SectionTypeValue[];

export function classicAppearance(appearance?: ResumeAppearance): ResumeAppearance {
  return { ...ResumeAppearanceSchema.parse({}), ...appearance, theme: "classic" };
}

export function newResume(title: string, orderIndex: number): ResumeDocument {
  return { id: crypto.randomUUID(), title, orderIndex, revision: 1,
    content: { ...structuredClone(DEFAULT_RESUME), name: title, description: "New resume" },
    configs: [{ ...structuredClone(DEFAULT_CONFIG), appearance: { ...classicAppearance(), paper: "a4" } }], activeConfigId: DEFAULT_CONFIG.id };
}

function getSection(resume: Resume, group: SectionTypeValue) {
  return resume.sections?.find(section => section.type === group);
}

export function entries(resume: Resume, group: Group): Entry[] {
  if (group === "profile") return [];
  if (group === "personalInfo") return resume.personalInfo?.contact ?? [];
  if (group === "softSkills" || group === "technologies") {
    const skills = getSection(resume, "skills");
    return skills?.type === "skills" ? skills.body[group] ?? [] : [];
  }
  const section = getSection(resume, group);
  return section && section.type !== "skills" ? section.body : [];
}
export function skillEntries(resume: Resume, group: SkillGroup): Entry[] {
  const skills = getSection(resume, "skills");
  return skills?.type === "skills" ? skills.body[group] ?? [] : [];
}
export const editorGroups = ["profile", "personalInfo", ...sections.filter(group => group !== "skills"),
  "skill:languages", "skill:technologies", "skill:softSkills"] as const;
export type EditorGroup = typeof editorGroups[number];
export const isSkill = (group: EditorGroup): group is `skill:${SkillGroup}` => group.startsWith("skill:");
export const skillGroup = (group: `skill:${SkillGroup}`) => group.slice(6) as SkillGroup;
export const editorLabel = (group: EditorGroup) => group === "skill:languages" ? "Programming languages"
  : isSkill(group) ? skillGroups[skillGroup(group)] : groupLabel(group);
export const listEntries = (resume: Resume, group: EditorGroup) => isSkill(group) ? skillEntries(resume, skillGroup(group)) : entries(resume, group);
export const entryTitle = (entry: Entry) => String(entry.jobTitle || entry.degreeName || entry.title || entry.name || entry.activityName || entry.value || "Untitled entry");

export function replaceEntries(resume: Resume, group: EditorGroup, values: Entry[]): Resume {
  if (group === "personalInfo") {
    return { ...resume, personalInfo: {
        ...DEFAULT_RESUME.personalInfo!, ...resume.personalInfo, contact: values as NonNullable<Resume["personalInfo"]>["contact"],
      } };
  }
  if (group === "profile") return resume;
  const type = isSkill(group) ? "skills" : group;
  const prior = getSection(resume, type);
  const body = isSkill(group)
    ? { ...(prior?.body ?? SECTION_DEFAULTS.skills), [skillGroup(group)]: values }
    : values;
  return { ...resume, sections: [...(resume.sections ?? []).filter(section => section.type !== type), { type, body } as ResumeSection] };
}

export function blankEntry(group: EditorGroup, id: number): Entry {
  if (group === "profile") return {};
  if (group === "personalInfo") return { id, type: "Website", value: "" };
  if (isSkill(group)) {
    const type = { languages: "LANG", technologies: "TECH", softSkills: "SOFT" }[skillGroup(group)];
    return { id, name: "", type };
  }
  return { id, ...SECTION_DEFAULTS[group] };
}

function ordered<T extends { id: number }>(items: T[], selected: number[], order?: number[]) {
  const rank = new Map(order?.map((id, index) => [id, index]));
  const inclusion = new Set(selected);
  return items.filter(item => inclusion.has(item.id)).sort((a, b) =>
    (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
}

const profileSchema = PersonalInfoSchema.omit({ contact: true });
const itemSchemas = {
  profile: profileSchema, personalInfo: ContactSchema, education: EducationItemSchema,
  work_experience: WorkExperienceSchema, project: ProjectSchema, certification: CertificationSchema,
  extracurricular: ExtraCurricularActivitySchema, languages: LanguageSchema, hobbies: HobbySchema,
};

export function itemErrors(group: EditorGroup, item: object) {
  const value = Object.fromEntries(Object.entries(item).map(([key, value]) =>
    [key, typeof value === "string" ? value.trim() : value]));
  if (group === "project") value.projectLink = normalizeResumeUrl(value.projectLink);
  if (group === "personalInfo" && value.type === "Website") {
    value.value = normalizeResumeUrl(value.value) ?? value.value;
  }
  const result = (isSkill(group) ? SkillItemSchema : itemSchemas[group]).safeParse(value);
  const errors: Record<string, string> = {};
  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = String(issue.path[0] ?? "");
      errors[field] ??= issue.message;
    }
  }
  return errors;
}
const isValidItem = (group: EditorGroup, item: object) => Object.keys(itemErrors(group, item)).length === 0;

export function assemble(doc: ResumeDocument): Resume {
  const config = configuration(doc);
  const source = doc.content;
  const order = [...new Set([...config.sectionOrder, ...sections])];
  const selected = config.selectedItems;
  const itemOrder = config.itemOrder;
  const personalInfo = source.personalInfo && isValidItem("profile", source.personalInfo) ? { ...source.personalInfo,
    contact: ordered(source.personalInfo.contact ?? [], selected.personalInfo, itemOrder?.personalInfo)
      .filter(item => isValidItem("personalInfo", item)) } : undefined;
  return normalizeResume({
    ...source, name: source.name.trim() || doc.title || "Resume", description: source.description.trim() || doc.title || "Resume",
    appearance: classicAppearance(config.appearance), personalInfo,
    sections: order.flatMap(type => {
      const section = getSection(source, type);
      if (!section) return [];
      if (section.type === "skills") {
        const pick = (group: SkillGroup) => ordered(section.body[group] ?? [], selected.skills[group], itemOrder?.skills[group])
          .filter(item => isValidItem(`skill:${group}`, item));
        return [{ type: "skills", body: { languages: pick("languages"), technologies: pick("technologies"), softSkills: pick("softSkills") } }];
      }
      return [{ type: section.type, body: ordered<{ id: number }>(section.body, selected[section.type], itemOrder?.[section.type])
        .filter(item => isValidItem(section.type, item)) } as ResumeSection];
    }),
  });
}
