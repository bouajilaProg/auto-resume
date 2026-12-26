import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins/username";
import { bearer } from "better-auth/plugins/bearer";
import { passkey } from "@better-auth/passkey";
import { db } from "@/db";
import { normalizeEmail, validInvitation } from "./invitations";

const portlessUrl = process.env.NODE_ENV !== "production" ? process.env.PORTLESS_URL : undefined;
export const appUrl = portlessUrl || process.env.BETTER_AUTH_URL || "http://localhost:16000";
const rpID = portlessUrl ? new URL(portlessUrl).hostname : process.env.PASSKEY_RP_ID || "localhost";

export const auth = betterAuth({
  baseURL: appUrl,
  database: drizzleAdapter(db, {
    provider: "sqlite",
  }),
  hooks: {
    before: createAuthMiddleware(async ctx => {
      if (ctx.path !== "/sign-up/email") return;
      const email = typeof ctx.body?.email === "string" ? normalizeEmail(ctx.body.email) : "";
      if (!email || !validInvitation(ctx.headers?.get("x-resume-invitation"), email,
        process.env.INVITE_SECRET ?? "", new Date(), process.env.INVITE_TIME_ZONE)) {
        throw new APIError("FORBIDDEN", { message: "Enter a valid invitation for this email address." });
      }
      return { context: { body: { ...ctx.body, email, name: ctx.body.name?.trim() || email.split("@")[0] } } };
    }),
  },
  emailAndPassword: {
    enabled: true,
  },
  plugins: [
    bearer({ requireSignature: true }),
    username(),
    passkey({
      rpID,
      rpName: "Auto Resume",
      origin: appUrl,
    }),
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // 1 day
  },
  trustedOrigins: [appUrl],
});
