import { auth } from "@/lib/auth";

export async function getSession(request: Request) {
  const requestHeaders = request.headers;
  const session = await auth.api.getSession({ headers: requestHeaders });
  const expectedUser = requestHeaders.get("x-account-id");
  if (expectedUser && expectedUser !== session?.user.id) return null;
  return session;
}

export async function requireSession(request: Request) {
  const session = await getSession(request);
  if (!session) {
    throw new Error("Unauthorized");
  }
  return session;
}
