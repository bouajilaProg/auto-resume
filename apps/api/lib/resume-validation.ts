import { z } from "zod";
import { ResumeConfigSchema } from "@autoresume/domain/config";
import { ResumeDraftSchema } from "@autoresume/domain/draft";

export class RequestError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export async function readJson(request: Request, maxBytes = 2 * 1024 * 1024): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError("A JSON body is required.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new RequestError("Request is too large.", 413);
    }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new RequestError("The request must contain valid JSON."); }
}

const jsonValue = (value: unknown) => {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return undefined; }
};
const configs = z.preprocess(jsonValue, z.array(ResumeConfigSchema).min(1).max(100).refine(items => new Set(items.map(item => item.id)).size === items.length, "Configuration IDs must be unique."));
export const ResumeWriteSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/).optional(),
  title: z.string().trim().min(1).max(200),
  content: z.preprocess(jsonValue, ResumeDraftSchema),
  configs,
  activeConfigId: z.string().max(100).nullable().optional(),
  orderIndex: z.number().int().min(0).max(100_000).default(0),
});
export const ResumeUpdateSchema = ResumeWriteSchema.omit({ id: true }).partial().extend({ revision: z.number().int().positive() });
export const ResumeImportSchema = z.object({
  action: z.literal("import"),
  batchId: z.string().uuid(),
  resumes: z.array(ResumeWriteSchema).min(1).max(100),
});
export function parseInput<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new RequestError(result.error.issues.map(issue => `${issue.path.join(".")}: ${issue.message}`).join("\n"), 422);
  return result.data;
}
export function validateActiveConfig(configs: { id: string }[], activeConfigId?: string | null) {
  if (activeConfigId && !configs.some(config => config.id === activeConfigId)) throw new RequestError("Active configuration does not exist.", 422);
}
export function errorResponse(error: unknown) {
  if (error instanceof RequestError) return Response.json({ error: error.message }, { status: error.status });
  console.error("Resume request failed:", error);
  return Response.json({ error: "Internal server error" }, { status: 500 });
}
