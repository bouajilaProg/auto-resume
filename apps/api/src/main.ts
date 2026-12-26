import { createServer } from "node:http";
import { Effect, Layer } from "effect";
import { HttpRouter, HttpServer, HttpServerRequest, HttpServerResponse } from "@effect/platform";
import { NodeHttpServer, NodeRuntime } from "@effect/platform-node";
import * as resumes from "../routes/resumes/route";
import * as resume from "../routes/resumes/[id]/route";
import * as pdf from "../routes/resumes/[id]/pdf/route";
import * as sync from "../routes/resumes/sync/route";
import { handleMcp } from "../routes/mcp/route";
import * as compile from "../routes/compile/route";
import * as auth from "../routes/auth/[...all]/route";
import { errorResponse } from "../lib/resume-validation";
import { health } from "../lib/health";
import { serveWeb } from "./web";

async function dispatch(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const method = request.method;
  if (url.pathname === "/api/mcp") return handleMcp(request);
  if (url.pathname.startsWith("/api/auth/")) return auth.GET(request);
  if (url.pathname === "/api/compile" && method === "POST") return compile.POST(request);
  if (url.pathname === "/api/resumes") {
    if (method === "GET") return resumes.GET(request);
    if (method === "POST") return resumes.POST(request);
  }
  if (url.pathname === "/api/resumes/sync" && method === "POST") return sync.POST(request);
  const match = url.pathname.match(/^\/api\/resumes\/([^/]+)(\/pdf)?$/);
  if (match) {
    const context = { params: Promise.resolve({ id: decodeURIComponent(match[1]) }) };
    if (match[2] && method === "GET") return pdf.GET(request, context);
    if (!match[2]) {
      if (method === "GET") return resume.GET(request, context);
      if (method === "PUT") return resume.PUT(request, context);
      if (method === "DELETE") return resume.DELETE(request, context);
    }
  }
  if (url.pathname.startsWith("/api/")) return Response.json({ error: "Endpoint not found", code: "NOT_FOUND" }, { status: 404 });
  const frontend = await serveWeb(url.pathname, method);
  if (frontend) return frontend;
  return Response.json({ error: "Not found" }, { status: 404 });
}
const handler = Effect.gen(function* () {
  const incoming = yield* HttpServerRequest.HttpServerRequest;
  const request = yield* HttpServerRequest.toWeb(incoming);
  const pathname = new URL(request.url).pathname;
  if (pathname === "/api/health/live") return HttpServerResponse.unsafeJson({ name: "backend", status: "ok" });
  if (pathname === "/api/health" || pathname.startsWith("/api/health/")) {
    const report = yield* health;
    if (pathname !== "/api/health") {
      const component = report.checks.find(check => check.name === pathname.split("/").at(-1));
      return HttpServerResponse.unsafeJson(component || { error: "Health component not found" }, { status: component ? component.status === "ok" ? 200 : 503 : 404 });
    }
    return HttpServerResponse.unsafeJson(report, { status: report.status === "ok" ? 200 : 503 });
  }
  const response = yield* Effect.tryPromise(() => dispatch(request)).pipe(
    Effect.catchAll(error => Effect.succeed(errorResponse(error))),
  );
  const requestId = crypto.randomUUID();
  response.headers.set("X-Request-ID", requestId);
  response.headers.set("X-Content-Type-Options", "nosniff");
  return HttpServerResponse.fromWeb(response);
});
const app = HttpRouter.empty.pipe(HttpRouter.all("*", handler));
const port = Number(process.env.PORT || (process.env.NODE_ENV === "production" ? 16000 : 16001));
const ServerLive = HttpServer.serve(app).pipe(Layer.provide(NodeHttpServer.layer(createServer, { port, host: process.env.HOST || "0.0.0.0" })));
console.log(`AutoResume Effect API listening on ${port}`);
NodeRuntime.runMain(Layer.launch(ServerLive));
