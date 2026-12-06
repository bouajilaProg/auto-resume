import { compile, type Resume } from "bouajila-resume-generator";
import { ResumeSchema } from "bouajila-resume-generator/types";
import { CompileCache } from "@/lib/compile-cache";
import { generatorFingerprint } from "@/lib/generator-fingerprint";
import { dataPath } from "@/lib/paths";

import { normalizeResume } from "@autoresume/domain/normalizeResume";
import { getSession } from "@/lib/auth-middleware";
import { ownedResume, saveGeneratedPdf } from "@/lib/pdf-service";
import { errorResponse, readJson, RequestError } from "@/lib/resume-validation";

let cache: Promise<CompileCache> | undefined;
function getCache() {
  return cache ??= generatorFingerprint().then(fingerprint => new CompileCache(dataPath(process.env.PDF_CACHE_PATH, "data/compile-cache"), fingerprint)).catch(error => { cache = undefined; throw error; });
}

export async function POST(req: Request) {
  try {
    const shouldSave = req.headers.get("x-save-pdf") === "true";
    const resumeId = req.headers.get("x-resume-id");
    const configId = req.headers.get("x-config-id") || "default";
    const session = await getSession(req);
    if (shouldSave && !session?.user) throw new RequestError("Sign in to store PDFs on the server.", 401);
    if (shouldSave && !resumeId) throw new RequestError("A resume ID is required.");
    const source = shouldSave ? ownedResume(session!.user.id, resumeId!, configId) : null;
    const assembledResume = await readJson(req) as Resume;
    if (!assembledResume || typeof assembledResume !== "object" || Array.isArray(assembledResume)) {
      return Response.json({ error: "Send a resume object." }, { status: 400 });
    }

    const normalizedResume = normalizeResume(assembledResume);

    const validation = ResumeSchema.safeParse(normalizedResume);
    if (!validation.success) {
      const details = validation.error.issues.map((issue) => {
        const path = issue.path.map((part, index) => {
          if (typeof part === "number") {
            if (issue.path[index - 1] === "sections") {
              const type = normalizedResume.sections?.[part]?.type;
              return typeof type === "string" ? type.replaceAll("_", " ") : `section ${part + 1}`;
            }
            return `entry ${part + 1}`;
          }
          if (part === "sections" || part === "body") return "";
          return String(part).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
        }).filter(Boolean).join(" → ");
        return { field: path, message: issue.message };
      });
      return Response.json({ error: "Please complete or correct these resume details.", details }, { status: 422 });
    }

    const compilation = await (await getCache()).get(session?.user.id || "guest", { personalInfo: validation.data.personalInfo, sections: validation.data.sections, appearance: validation.data.appearance }, async () => {
      const result = await compile(validation.data);
      if (!result.success || !result.data.buffer) {
        console.error("PDF generation failed:", result.error);
        throw new RequestError("The PDF could not be generated. Please retry or check the PDF service configuration.", 503);
      }
      return new Uint8Array(result.data.buffer);
    });
    const pdfBuffer = new Uint8Array(compilation.buffer);

    let stored = !shouldSave;
    if (shouldSave && source && session) {
      try {
        await saveGeneratedPdf({ userId: session.user.id, resumeId: source.id, configId,
          revision: source.revision, buffer: pdfBuffer, fileName: `${assembledResume.name || "resume"}.pdf` });
        stored = true;
      } catch (error) {
        console.error("PDF generated but server storage failed:", error);
      }
    }

    return new Response(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "ETag": `"${compilation.hash}"`,
        "X-Content-Hash": compilation.hash,
        "X-PDF-Cache": compilation.cached ? "hit" : "miss",
        "X-PDF-Stored": shouldSave ? String(stored) : "not-requested",
        "Cache-Control": "no-store",
        "Content-Disposition": `inline; filename="resume.pdf"`,
      },
    });
  } catch (error: unknown) {
    if (error instanceof RequestError) return errorResponse(error);
    console.error("Compilation error:", error);
    if (error instanceof SyntaxError) {
      return Response.json({ error: "The request must contain valid JSON." }, { status: 400 });
    }
    return Response.json({ error: "The PDF service encountered an unexpected error. Please try again." }, { status: 500 });
  }
}
