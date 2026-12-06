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
