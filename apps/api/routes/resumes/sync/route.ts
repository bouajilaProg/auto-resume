import { getSession } from "@/lib/auth-middleware";
import { db, sqlite } from "@/db";
import { resume } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { nanoid } from "nanoid";
import { errorResponse, parseInput, readJson, ResumeImportSchema, validateActiveConfig } from "@/lib/resume-validation";

export async function POST(req: Request) {
  try {
    const session = await getSession(req);
    if (!session?.user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const body = parseInput(ResumeImportSchema, await readJson(req));
    body.resumes.forEach(item => validateActiveConfig(item.configs, item.activeConfigId));
    db.transaction(tx => {
      const inserted = sqlite.prepare("INSERT INTO resume_import (user_id, batch_id) VALUES (?, ?) ON CONFLICT DO NOTHING").run(session.user.id, body.batchId);
      if (!inserted.changes) return;
      const now = new Date();
      for (const item of body.resumes) {
        tx.insert(resume).values({
          ...item, id: nanoid(), userId: session.user.id,
          content: JSON.stringify(item.content), configs: JSON.stringify(item.configs),
          revision: 1, schemaVersion: 1, createdAt: now, updatedAt: now,
        }).run();
      }
    });
    const records = db.select().from(resume).where(eq(resume.userId, session.user.id)).orderBy(asc(resume.orderIndex), asc(resume.createdAt)).all();
    return Response.json({ resumes: records.map(item => ({ ...item, content: JSON.parse(item.content), configs: JSON.parse(item.configs) })) });
  } catch (error) { return errorResponse(error); }
}
