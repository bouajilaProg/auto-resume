import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import {
  activeResumeVersion, copyResumeVersion, DEFAULT_CONFIG, MAX_RESUME_VERSIONS,
  ResumeConfigSchema, ResumeVersionNameSchema, SectionTypeSchema,
} from "@autoresume/domain/config";
import { DEFAULT_RESUME } from "@autoresume/domain/defaults";
import { ResumeDraftSchema } from "@autoresume/domain/draft";
import type { ResumeDocument } from "@autoresume/domain/resumeRepository";
import { appUrl } from "../../lib/auth";
import { getSession } from "../../lib/auth-middleware";
import { errorResponse, readJson, RequestError } from "../../lib/resume-validation";
import * as resumes from "../resumes/route";
import * as resume from "../resumes/[id]/route";

const resumeId = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const versionId = z.string().min(1).max(100);
const revision = z.number().int().positive().describe("Current resume revision from get_resume.");
const title = z.string().trim().min(1).max(200);
const selection = ResumeConfigSchema.shape.selectedItems.partial().extend({
  skills: ResumeConfigSchema.shape.selectedItems.shape.skills.partial().optional(),
}).describe("Entry IDs to include by section. Omitted sections keep their current selections.");
const entryGroups = ["personalInfo", ...SectionTypeSchema.options.filter(section => section !== "skills")] as const;
const skillGroups = ["languages", "technologies", "softSkills"] as const;
type EntrySelection = z.infer<typeof selection>;

function selectionFor(content: ResumeDocument["content"]) {
  const selected = structuredClone(DEFAULT_CONFIG.selectedItems);
  selected.personalInfo = content.personalInfo?.contact?.map(item => item.id) ?? [];
  for (const section of content.sections ?? []) {
    if (section.type === "skills") {
      selected.skills.languages = section.body.languages?.map(item => item.id) ?? [];
      selected.skills.technologies = section.body.technologies?.map(item => item.id) ?? [];
      selected.skills.softSkills = section.body.softSkills?.map(item => item.id) ?? [];
    } else {
      selected[section.type] = section.body.map(item => item.id);
    }
  }
  return selected;
}

function checkSelection(available: ReturnType<typeof selectionFor>, selection: EntrySelection) {
  for (const group of entryGroups) {
    const unknown = selection[group]?.find(id => !available[group].includes(id));
    if (unknown !== undefined) throw new RequestError(`selectedItems.${group}: unknown entry ID ${unknown}.`, 422);
  }
  for (const group of skillGroups) {
    const unknown = selection.skills?.[group]?.find(id => !available.skills[group].includes(id));
    if (unknown !== undefined) throw new RequestError(`selectedItems.skills.${group}: unknown entry ID ${unknown}.`, 422);
  }
}

function retainEntries(available: ReturnType<typeof selectionFor>, order: ReturnType<typeof selectionFor>) {
  const result = { ...order, skills: { ...order.skills } };
  for (const group of entryGroups) result[group] = order[group].filter(id => available[group].includes(id));
  for (const group of skillGroups) result.skills[group] = order.skills[group].filter(id => available.skills[group].includes(id));
  return result;
}

function registerResumeTools(server: McpServer, original: Request, headers: Headers) {
  const apiRequest = (method: string, id?: string, body?: object) =>
    new Request(new URL(id ? `/api/resumes/${id}` : "/api/resumes", original.url), {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
  const context = (id: string) => ({ params: Promise.resolve({ id }) });
  const result = (value: object) => ({
    content: [{ type: "text" as const, text: JSON.stringify(value) }],
    structuredContent: { ...value },
  });
  const failure = (message: string, status: number) => ({ ...result({ error: message, status }), isError: true });
  async function apiResult<T>(response: Response): Promise<T> {
    const body = await response.json();
    if (!response.ok) throw new RequestError(body.message ?? body.error ?? "Resume request failed.", response.status);
    return body as T;
  }
  const read = async (id: string) =>
    (await apiResult<{ resume: ResumeDocument }>(await resume.GET(apiRequest("GET", id), context(id)))).resume;
  const write = async (id: string, body: object) =>
    apiResult<{ resume: ResumeDocument }>(await resume.PUT(apiRequest("PUT", id, body), context(id)));
  const run = async (operation: () => Promise<object>) => {
    try { return result(await operation()); }
    catch (error) {
      if (error instanceof RequestError) return failure(error.message, error.status);
      console.error("MCP resume tool failed:", error);
      return failure("Internal server error.", 500);
    }
  };
  const readForWrite = async (id: string, expected: number) => {
    const current = await read(id);
    if (current.revision !== expected) throw new RequestError("The resume changed. Read it again before updating.", 409);
    return current;
  };

  server.registerTool("list_resumes", {
    description: "List the signed-in account's resumes and the names and IDs of their versions.",
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, () => run(async () => {
    const { resumes: documents } = await apiResult<{ resumes: ResumeDocument[] }>(await resumes.GET(apiRequest("GET")));
    return { resumes: documents.map(doc => ({
      id: doc.id, title: doc.title, revision: doc.revision, activeVersionId: activeResumeVersion(doc).id,
      versions: doc.configs.map(({ id, name }) => ({ id, name })),
    })) };
  }));
  server.registerTool("get_resume", {
    description: "Get a resume's shared content, version settings and current revision.",
    inputSchema: { resumeId },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ resumeId }) => run(async () => ({ resume: await read(resumeId) })));

  server.registerTool("create_resume", {
    description: "Create a resume with a Main version that includes the supplied entries.",
    inputSchema: { title, content: ResumeDraftSchema.optional() },
    annotations: { destructiveHint: false, openWorldHint: false },
  }, ({ title, content }) => run(async () => {
    const source = { ...structuredClone(content ?? DEFAULT_RESUME), name: title };
    const main = { ...structuredClone(DEFAULT_CONFIG), name: "Main", selectedItems: selectionFor(source) };
    return apiResult(await resumes.POST(apiRequest("POST", undefined, {
      title, content: source, configs: [main], activeConfigId: main.id,
    })));
  }));

  server.registerTool("update_resume", {
    description: "Rename a resume or replace its shared content. For entry edits, read the resume first and preserve IDs and entries you want to keep. Shared entry changes apply across versions.",
    inputSchema: { resumeId, revision, title: title.optional(), content: ResumeDraftSchema.optional() },
    annotations: { openWorldHint: false },
  }, ({ resumeId, revision, title, content }) => run(async () => {
    const current = await readForWrite(resumeId, revision);
    const nextTitle = title ?? current.title;
    const nextContent = content || title ? { ...(content ?? current.content), name: nextTitle } : undefined;
    const available = content ? selectionFor(content) : undefined;
    const configs = available && current.configs.map(version => ({
      ...version,
      selectedItems: retainEntries(available, version.selectedItems),
      itemOrder: version.itemOrder && retainEntries(available, version.itemOrder),
    }));
    return write(resumeId, { revision, title, content: nextContent, configs });
  }));

  server.registerTool("create_resume_version", {
    description: "Create a version from the active version or a specified source version. Later selection changes apply only to the new version.",
    inputSchema: { resumeId, revision, name: ResumeVersionNameSchema, sourceVersionId: versionId.optional() },
    annotations: { destructiveHint: false, openWorldHint: false },
  }, ({ resumeId, revision, name, sourceVersionId }) => run(async () => {
    const current = await readForWrite(resumeId, revision);
    if (current.configs.length >= MAX_RESUME_VERSIONS) throw new RequestError("This resume has reached the version limit.", 422);
    const source = sourceVersionId === undefined ? activeResumeVersion(current) : current.configs.find(version => version.id === sourceVersionId);
    if (!source) throw new RequestError("Source version not found.", 404);
    const version = copyResumeVersion(source, crypto.randomUUID(), name);
    return write(resumeId, { revision, configs: [...current.configs, version], activeConfigId: version.id });
  }));

  server.registerTool("update_resume_version", {
    description: "Rename a version, edit its entry selections, or make it active. Pass an empty ID array to hide a whole section for this version.",
    inputSchema: { resumeId, revision, versionId, name: ResumeVersionNameSchema.optional(), selectedItems: selection.optional(), makeActive: z.boolean().optional() },
    annotations: { openWorldHint: false },
  }, ({ resumeId, revision, versionId, name, selectedItems, makeActive }) => run(async () => {
    const current = await readForWrite(resumeId, revision);
    const version = current.configs.find(version => version.id === versionId);
    if (!version) throw new RequestError("Version not found.", 404);
    if (selectedItems) checkSelection(selectionFor(current.content), selectedItems);
    const selected = { ...version.selectedItems, ...selectedItems, skills: { ...version.selectedItems.skills, ...selectedItems?.skills } };
    const configs = current.configs.map(item => item.id === versionId ? { ...item, name: name ?? item.name, selectedItems: selected } : item);
    return write(resumeId, { revision, configs, activeConfigId: makeActive ? versionId : undefined });
  }));

  server.registerTool("delete_resume_version", {
    description: "Delete a version while keeping the resume's shared content. The last version cannot be deleted.",
    inputSchema: { resumeId, revision, versionId },
    annotations: { destructiveHint: true, openWorldHint: false },
  }, ({ resumeId, revision, versionId }) => run(async () => {
    const current = await readForWrite(resumeId, revision);
    const configs = current.configs.filter(version => version.id !== versionId);
    if (configs.length === current.configs.length) throw new RequestError("Version not found.", 404);
    if (!configs.length) throw new RequestError("The last version cannot be deleted.", 422);
    const activeConfigId = activeResumeVersion(current).id === versionId ? configs[0].id : current.activeConfigId;
    return write(resumeId, { revision, configs, activeConfigId });
  }));
}

export async function handleMcp(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(appUrl).origin) return Response.json({ error: "Invalid origin." }, { status: 403 });
  const authorization = request.headers.get("authorization");
  if (!authorization?.match(/^Bearer \S+$/i)) return unauthorized();
  const headers = new Headers({ authorization, "content-type": "application/json" });
  if (!await getSession(new Request(request.url, { headers }))) return unauthorized();
  const server = new McpServer({ name: "autoresume", version: "1.0.0" });
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
  try {
    const parsedBody = request.method === "POST" ? await readJson(request) : undefined;
    registerResumeTools(server, request, headers);
    await server.connect(transport);
    return await transport.handleRequest(request, { parsedBody });
  } catch (error) {
    return errorResponse(error);
  } finally {
    await server.close();
  }
}

function unauthorized() {
  return Response.json({ error: "A valid AutoResume bearer session is required." },
    { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="AutoResume"' } });
}
