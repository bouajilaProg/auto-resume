import { getSession } from "@/lib/auth-middleware";
import { db } from "@/db";
import { resume } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { nanoid } from "nanoid";
import { errorResponse, parseInput, readJson, ResumeWriteSchema, validateActiveConfig } from "@/lib/resume-validation";

export async function GET(req: Request) {
  try {
    const session = await getSession(req);
    if (!session?.user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const resumes = await db
      .select()
      .from(resume)
      .where(eq(resume.userId, session.user.id))
      .orderBy(asc(resume.orderIndex), asc(resume.createdAt));

    const parsed = resumes.map((r) => ({
      ...r,
      content: typeof r.content === "string" ? JSON.parse(r.content) : r.content,
      configs: typeof r.configs === "string" ? JSON.parse(r.configs) : r.configs,
    }));

    return Response.json({ resumes: parsed });
  } catch (error) {
    console.error("Failed to fetch resumes:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSession(req);
    if (!session?.user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id, title, content, configs, activeConfigId, orderIndex } = parseInput(ResumeWriteSchema, await readJson(req));
    validateActiveConfig(configs, activeConfigId);

    const resumeId = id || nanoid();
    const now = new Date();

    const newResume = {
      id: resumeId,
      userId: session.user.id,
      title: title || (typeof content === "object" && content.name) || "Untitled Resume",
      content: typeof content === "string" ? content : JSON.stringify(content),
      configs: typeof configs === "string" ? configs : JSON.stringify(configs),
      activeConfigId: activeConfigId || null,
      orderIndex: typeof orderIndex === "number" ? orderIndex : 0,
      schemaVersion: 1,
      revision: 1,
      createdAt: now,
      updatedAt: now,
    };

    const existing = db.select().from(resume).where(eq(resume.id, resumeId)).get();
    if (existing) {
      if (existing.userId !== session.user.id) return Response.json({ error: "Resume ID unavailable." }, { status: 409 });
      return Response.json({ resume: { ...existing, content: JSON.parse(existing.content), configs: JSON.parse(existing.configs) } });
    }
    await db.insert(resume).values(newResume);

    return Response.json({
      resume: {
        ...newResume,
        content: typeof content === "string" ? JSON.parse(content) : content,
        configs: typeof configs === "string" ? JSON.parse(configs) : configs,
      },
    }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
