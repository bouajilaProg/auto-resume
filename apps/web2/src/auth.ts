import { createAuthClient } from "better-auth/react";
import { usernameClient } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";

export const auth = createAuthClient({ plugins: [usernameClient(), passkeyClient()] });

export async function sessionAccount() {
  const { data, error } = await auth.getSession({ fetchOptions: { cache: "no-store" } });
  if (error && error.status !== 401) throw new Error("Could not reach the sign-in service.");
  return data ? { id: data.user.id, name: data.user.name, expiresAt: String(data.session.expiresAt) } : null;
}
