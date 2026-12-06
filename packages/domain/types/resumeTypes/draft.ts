import { z } from "zod";
import { ResumeSchema } from "./index.js";
import type { Resume } from "./index.js";

// Drafts must have the generator's structure, but unfinished text fields are valid.
// Strict generator validation still runs before PDF compilation.
function draftSchema(schema: z.ZodType): z.ZodType {
  if (schema instanceof z.ZodString) return z.string().max(20_000);
  if (schema instanceof z.ZodObject) {
    return z.object(Object.fromEntries(Object.entries(schema.shape).map(([key, value]) => [key, draftSchema(value as z.ZodType)])));
  }
  if (schema instanceof z.ZodArray) return z.array(draftSchema(schema.element as z.ZodType)).max(500);
  if (schema instanceof z.ZodOptional) return draftSchema(schema.unwrap() as z.ZodType).optional();
  if (schema instanceof z.ZodNullable) return draftSchema(schema.unwrap() as z.ZodType).nullable();
  if (schema instanceof z.ZodUnion) {
    return z.union(schema.options.map(option => draftSchema(option as z.ZodType)) as [z.ZodType, z.ZodType, ...z.ZodType[]]);
  }
  return schema;
}

export const ResumeDraftSchema = draftSchema(ResumeSchema) as z.ZodType<Resume>;
