import { getSession } from "@/lib/auth-middleware";
import { db } from "@/db";
import { resume, generatedPdf } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { contentHash } from "@/lib/compile-cache";
import { deletePdf } from "@/lib/pdf-service";
import { errorResponse, parseInput, readJson, ResumeUpdateSchema, validateActiveConfig } from "@/lib/resume-validation";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(req);
    if (!session?.user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const existing = await db
      .select()
      .from(resume)
      .where(and(eq(resume.id, id), eq(resume.userId, session.user.id)))
      .get();

    if (!existing) {
      return Response.json({ error: "Resume not found" }, { status: 404 });
    }

    return Response.json({
      resume: {
        ...existing,
        content: typeof existing.content === "string" ? JSON.parse(existing.content) : existing.content,
        configs: typeof existing.configs === "string" ? JSON.parse(existing.configs) : existing.configs,
      },
    });
  } catch (error) {
    console.error("Failed to fetch resume:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(req);
    if (!session?.user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = parseInput(ResumeUpdateSchema, await readJson(req));
    const { title, content, configs, activeConfigId, orderIndex, revision } = body;

    const existing = await db
      .select()
      .from(resume)
      .where(and(eq(resume.id, id), eq(resume.userId, session.user.id)))
      .get();

    if (!existing) {
      return Response.json({ error: "Resume not found" }, { status: 404 });
    }

    // Revision conflict detection
    if (revision !== existing.revision) {
      return Response.json(
        {
          error: "Conflict",
          message: "A newer revision exists on the server.",
          serverRevision: existing.revision,
        },
        { status: 409 }
      );
    }

    const updates: Partial<Omit<typeof resume.$inferInsert, "revision">> & { revision: ReturnType<typeof sql> } = {
      updatedAt: new Date(),
      revision: sql`${resume.revision} + 1`,
    };

    if (title !== undefined) updates.title = title;
    if (content !== undefined) updates.content = typeof content === "string" ? content : JSON.stringify(content);
    if (configs !== undefined) updates.configs = typeof configs === "string" ? configs : JSON.stringify(configs);
    if (activeConfigId !== undefined) updates.activeConfigId = activeConfigId;
    if (orderIndex !== undefined) updates.orderIndex = orderIndex;

    validateActiveConfig(configs ?? JSON.parse(existing.configs), activeConfigId === undefined ? existing.activeConfigId : activeConfigId);
    const unchanged = (title === undefined || title === existing.title)
      && (content === undefined || contentHash(content) === contentHash(JSON.parse(existing.content)))
      && (configs === undefined || contentHash(configs) === contentHash(JSON.parse(existing.configs)))
      && (activeConfigId === undefined || activeConfigId === existing.activeConfigId)
      && (orderIndex === undefined || orderIndex === existing.orderIndex);
    if (unchanged) return Response.json({ resume: { ...existing, content: JSON.parse(existing.content), configs: JSON.parse(existing.configs) } });
    const write = db.update(resume).set(updates)
      .where(and(eq(resume.id, id), eq(resume.userId, session.user.id), eq(resume.revision, revision)))
      .returning().get();
    if (!write) return Response.json({ error: "Conflict" }, { status: 409 });

    const updated = write;

    return Response.json({
      resume: updated
        ? {
            ...updated,
            content: typeof updated.content === "string" ? JSON.parse(updated.content) : updated.content,
            configs: typeof updated.configs === "string" ? JSON.parse(updated.configs) : updated.configs,
          }
        : null,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(req);
    if (!session?.user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const existing = await db
      .select()
      .from(resume)
      .where(and(eq(resume.id, id), eq(resume.userId, session.user.id)))
      .get();

    if (!existing) {
      return Response.json({ error: "Resume not found" }, { status: 404 });
    }

    // Delete associated generated PDFs
    const pdfs = await db
      .select()
      .from(generatedPdf)
      .where(and(eq(generatedPdf.resumeId, id), eq(generatedPdf.userId, session.user.id)))
      .all();

    for (const p of pdfs) {
      await deletePdf(p.id, session.user.id);
    }

    await db
      .delete(resume)
      .where(and(eq(resume.id, id), eq(resume.userId, session.user.id)));

    return Response.json({ success: true });
  } catch (error) {
    console.error("Failed to delete resume:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
