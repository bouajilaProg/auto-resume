import { z } from "zod";
import { CertificationSchema } from "./certif.type.js";
import { EducationItemSchema } from "./education.type.js";
import { WorkExperienceSchema } from "./experience.type.js";
import { ExtraCurricularActivitySchema } from "./extraCurr.type.js";
import { HobbiesSchema } from "./hobbies.type.js";
import { LanguagesSchema } from "./languages.type.js";
import { PersonalInfoSchema } from "./personalInfo.type.js";
import { ProjectSchema } from "./project.type.js";
import { SkillsSchema } from "./skills.type.js";

// 1. Define the possible section types as constants
export const SectionType = {
  Education: "education",
  Project: "project",
  WorkExperience: "work_experience",
  Skills: "skills",
  Certification: "certification",
  ExtraCurricular: "extracurricular",
  Hobbies: "hobbies",
  Languages: "languages",
} as const;

export type SectionTypeValue = typeof SectionType[keyof typeof SectionType];

export type ResumeSection = z.infer<typeof ResumeSectionSchema>;

export type Resume = z.infer<typeof ResumeSchema>;

// --- Zod Schemas ---

export const ResumeSectionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal(SectionType.Education),
    body: z.array(EducationItemSchema, { error: "Education body must be a list" }),
  }),
  z.object({
    type: z.literal(SectionType.Project),
    body: z.array(ProjectSchema, { error: "Projects body must be a list" }),
  }),
  z.object({
    type: z.literal(SectionType.WorkExperience),
    body: z.array(WorkExperienceSchema, { error: "Work experience body must be a list" }),
  }),
  z.object({
    type: z.literal(SectionType.Skills),
    body: SkillsSchema,
  }),
  z.object({
    type: z.literal(SectionType.Certification),
    body: z.array(CertificationSchema, { error: "Certifications body must be a list" }),
  }),
  z.object({
    type: z.literal(SectionType.ExtraCurricular),
    body: z.array(ExtraCurricularActivitySchema, { error: "Extra-curricular body must be a list" }),
  }),
  z.object({
    type: z.literal(SectionType.Hobbies),
    body: HobbiesSchema,
  }),
  z.object({
    type: z.literal(SectionType.Languages),
    body: LanguagesSchema,
  }),
]);

export const ResumeAppearanceSchema = z.object({
  theme: z.enum(["standard", "compact", "classic"]).default("standard"),
  paper: z.enum(["us-letter", "a4"]).default("us-letter"),
  textSize: z.enum(["small", "regular", "large"]).default("regular"),
  spacing: z.enum(["tight", "regular", "relaxed"]).default("regular"),
});

export type ResumeAppearance = z.infer<typeof ResumeAppearanceSchema>;

export const ResumeSchema = z.object({
  appearance: ResumeAppearanceSchema.optional(),
  name: z.string({ error: "Resume name is required" })
    .min(1, { error: "Resume name can not be empty" }),
  description: z.string({ error: "Resume description is required" })
    .min(1, { error: "Resume description can not be empty" }),
  lastUpdate: z.string({ error: "Last update date is required" })
    .min(1, { error: "Last update date can not be empty" }),
  personalInfo: PersonalInfoSchema.optional(),
  sections: z.array(ResumeSectionSchema, {
    error: "Sections must be a list",
  }).optional(),
});
