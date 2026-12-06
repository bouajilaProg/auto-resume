import { invitationSlot, invitationToken, normalizeEmail } from "../apps/api/lib/invitations";

const email = normalizeEmail(process.argv[2] ?? "");
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Usage: pnpm invite person@example.com");
  process.exit(1);
}
const date = new Date();
const timeZone = process.env.INVITE_TIME_ZONE || "Africa/Tunis";
try {
  console.error(`Invitation for ${email} · ${invitationSlot(date, timeZone)} (${timeZone}), valid until the next quarter`);
  console.log(invitationToken(email, process.env.INVITE_SECRET ?? "", date, timeZone));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not generate invitation.");
  process.exitCode = 1;
}
