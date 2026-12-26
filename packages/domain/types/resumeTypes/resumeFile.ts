import { z } from "zod";
import type { ResumeDocument } from "../../resumeRepository.js";
import { activeResumeVersion, ResumeConfigListSchema } from "./config.js";
import { ResumeDraftSchema } from "./draft.js";

const ResumeFileSchema = z.object({
  version: z.literal(1),
  title: z.string().min(1).max(200).refine(title => Boolean(title.trim())),
  content: ResumeDraftSchema,
  configs: ResumeConfigListSchema,
  activeConfigId: z.string().nullish(),
}).refine(file => file.activeConfigId == null || file.configs.some(config => config.id === file.activeConfigId),
  { path: ["activeConfigId"], message: "The active version is missing." });

export function serializeResumeFile(doc: ResumeDocument) {
  const { title, content, configs } = doc;
  return JSON.stringify({ version: 1, title, content, configs, activeConfigId: activeResumeVersion(doc).id }, null, 2);
}

export function parseResumeFile(source: string) {
  const { title, content, configs, activeConfigId } = ResumeFileSchema.parse(JSON.parse(source));
  return { title, content, configs, activeConfigId: activeResumeVersion({ configs, activeConfigId }).id };
}
