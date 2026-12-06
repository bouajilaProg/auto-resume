import { getSession } from "@/lib/auth-middleware";
import { getLatestPdf } from "@/lib/pdf-service";
import { errorResponse } from "@/lib/resume-validation";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(req);
    if (!session?.user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: resumeId } = await params;
    const configId = new URL(req.url).searchParams.get("configId") || undefined;

    const record = await getLatestPdf(resumeId, configId, session.user.id);
    if (!record) {
      return Response.json({ error: "No generated PDF found for this resume version." }, { status: 404 });
    }

    const fileBuffer = record.buffer;

    return new Response(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="resume.pdf"; filename*=UTF-8''${encodeURIComponent(record.fileName)}`,
        "Content-Length": fileBuffer.byteLength.toString(),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
