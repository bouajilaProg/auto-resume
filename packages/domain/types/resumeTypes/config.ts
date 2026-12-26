import { ResumeAppearanceSchema } from "bouajila-resume-generator/types";
import { z } from "zod";

export const SectionTypeSchema = z.enum([
  "education",
  "project",
  "work_experience",
  "skills",
  "certification",
  "extracurricular",
  "hobbies",
  "languages",
]);

export const ResumeConfigSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  lastUpdate: z.string().optional(),
  appearance: ResumeAppearanceSchema.optional(),
  sectionOrder: z.array(SectionTypeSchema),
  skillOrder: z.array(z.enum(["languages", "technologies", "softSkills"])).max(3).optional(),
  selectedItems: z.object({
    personalInfo: z.array(z.number()),
    education: z.array(z.number()),
    work_experience: z.array(z.number()),
    project: z.array(z.number()),
    certification: z.array(z.number()),
    extracurricular: z.array(z.number()),
    hobbies: z.array(z.number()),
    languages: z.array(z.number()),
    skills: z.object({
      languages: z.array(z.number()),
      technologies: z.array(z.number()),
      softSkills: z.array(z.number()),
    }),
  }),
  itemOrder: z.object({
    personalInfo: z.array(z.number()),
    education: z.array(z.number()),
    work_experience: z.array(z.number()),
    project: z.array(z.number()),
    certification: z.array(z.number()),
    extracurricular: z.array(z.number()),
    hobbies: z.array(z.number()),
    languages: z.array(z.number()),
    skills: z.object({
      languages: z.array(z.number()),
      technologies: z.array(z.number()),
      softSkills: z.array(z.number()),
    }),
  }).optional(),
});

export type ResumeConfig = z.infer<typeof ResumeConfigSchema>;
export const MAX_RESUME_VERSIONS = 100;
export const ResumeVersionNameSchema = z.string().trim().min(1).max(200);
export const ResumeConfigListSchema = ResumeConfigSchema.array().min(1).max(MAX_RESUME_VERSIONS)
  .refine(items => new Set(items.map(item => item.id)).size === items.length, "Configuration IDs must be unique.");

export const DEFAULT_CONFIG: ResumeConfig = {
  id: "default",
  name: "Standard Resume",
  description: "A standard resume with default sections.",
  lastUpdate: new Date().toLocaleDateString(),
  sectionOrder: [
    "education",
    "work_experience",
    "project",
    "skills",
    "certification",
    "extracurricular",
    "languages",
    "hobbies",
  ],
  selectedItems: {
    personalInfo: [],
    education: [],
    work_experience: [],
    project: [],
    certification: [],
    extracurricular: [],
    hobbies: [],
    languages: [],
    skills: {
      languages: [],
      technologies: [],
      softSkills: [],
    },
  },
  itemOrder: {
    personalInfo: [],
    education: [],
    work_experience: [],
    project: [],
    certification: [],
    extracurricular: [],
    hobbies: [],
    languages: [],
    skills: {
      languages: [],
      technologies: [],
      softSkills: [],
    },
  },
};

export function activeResumeVersion(doc: { configs: ResumeConfig[]; activeConfigId?: string | null }) {
  return doc.configs.find(config => config.id === doc.activeConfigId) ?? doc.configs[0] ?? DEFAULT_CONFIG;
}

export function copyResumeVersion(source: ResumeConfig, id: string, name: string): ResumeConfig {
  return { ...structuredClone(source), id, name };
}
