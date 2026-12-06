import { createHmac, timingSafeEqual } from "node:crypto";

export function invitationSlot(date: Date, timeZone = "Africa/Tunis") {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const value = (key: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === key)?.value;
  const quarter = Math.floor(Number(value("minute")) / 15) + 1;
  return `${value("year")}-${value("month")}-${value("day")}:${value("hour")}:${quarter}`;
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function invitationToken(email: string, secret: string, date = new Date(), timeZone?: string) {
  if (secret.length < 32) throw new Error("Set INVITE_SECRET to a private value of at least 32 characters.");
  return createHmac("sha256", secret)
    .update(`autoresume:invite:v1:${invitationSlot(date, timeZone)}:${normalizeEmail(email)}`)
    .digest("base64url");
}

export function validInvitation(token: string | null | undefined, email: string, secret: string, date = new Date(), timeZone?: string) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token) || secret.length < 32) return false;
  const expected = invitationToken(email, secret, date, timeZone);
  return timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}
