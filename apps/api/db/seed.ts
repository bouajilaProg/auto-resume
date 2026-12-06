import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { eq, max } from "drizzle-orm";
import { DEFAULT_CONFIG, type ResumeConfig } from "@autoresume/domain/config";
import { normalizeResume } from "@autoresume/domain/normalizeResume";
import { ResumeSchema } from "bouajila-resume-generator/types";
import { ResumeDraftSchema } from "@autoresume/domain/draft";
import type { Resume } from "bouajila-resume-generator/types";
import { dataPath } from "../lib/paths";
import { db, sqlite } from "./index";
import { resume, user } from "./schema";
import { invitationToken, normalizeEmail } from "../lib/invitations";

function seedConfiguration(content: Resume): ResumeConfig {
  const config = structuredClone(DEFAULT_CONFIG);
  config.appearance = content.appearance;
  config.sectionOrder = [...new Set([...(content.sections ?? []).map(section => section.type), ...config.sectionOrder])];
  config.selectedItems.personalInfo = content.personalInfo?.contact?.map(item => item.id) ?? [];
  for (const section of content.sections ?? []) {
    if (section.type === "skills") {
      config.selectedItems.skills = {
        languages: section.body.languages?.map(item => item.id) ?? [],
        technologies: section.body.technologies?.map(item => item.id) ?? [],
        softSkills: section.body.softSkills?.map(item => item.id) ?? [],
      };
    } else {
      config.selectedItems[section.type] = section.body.map(item => item.id);
    }
  }
  return config;
}

async function seed() {
  const username = process.env.SEED_USERNAME || "bouajila";
  const explicitEmail = process.env.SEED_EMAIL;
  const email = normalizeEmail(explicitEmail || `${username}@internal.local`);
  const password = process.env.SEED_PASSWORD;
  const directory = new URL("./examples/", import.meta.url);
  const seedFile = process.env.SEED_RESUME_FILE;
  if (seedFile && !explicitEmail) throw new Error("SEED_EMAIL is required when importing a resume file.");
  const files = seedFile ? [dataPath(seedFile, "")] : readdirSync(directory)
    .filter(file => file.endsWith(".json")).sort().map(file => new URL(file, directory));
  const samples = files.map(source => {
    const data = JSON.parse(readFileSync(source, "utf8"));
    const file = typeof source === "string" ? basename(source) : basename(source.pathname);
    const name = data.name || data.personalInfo?.name || "Sample resume";
    const content = ResumeDraftSchema.parse({
      ...data, name, description: data.description || "Example resume", lastUpdate: data.lastUpdate || new Date().toISOString(),
    });
    if (seedFile) ResumeSchema.parse(normalizeResume(content));
    return { file, name, content, config: seedConfiguration(content) };
  });

  let owner = db.select().from(user).where(explicitEmail ? eq(user.email, email) : eq(user.username, username)).get();
  if (!owner) {
    if (seedFile) throw new Error("The destination account must exist before importing a resume.");
    if (!password) throw new Error("SEED_PASSWORD is required when creating the initial account.");
    const { auth } = await import("../lib/auth");
    const token = invitationToken(email, process.env.INVITE_SECRET ?? "", new Date(), process.env.INVITE_TIME_ZONE);
    const result = await auth.api.signUpEmail({
      body: { email, password, name: process.env.SEED_NAME || (explicitEmail ? email.split("@")[0] : username),
        ...(explicitEmail ? {} : { username }) },
      headers: new Headers({ "x-resume-invitation": token }),
    });
    owner = db.select().from(user).where(eq(user.id, result.user.id)).get();
  }
  if (!owner) throw new Error("The seed account could not be loaded.");
  const userId = owner.id;
  const inserted = db.transaction(tx => {
    let position = (tx.select({ position: max(resume.orderIndex) }).from(resume)
      .where(eq(resume.userId, userId)).get()?.position ?? -1) + 1;
    let count = 0;
    for (const { file, name, content, config } of samples) {
      const id = "seed_" + createHash("sha256").update(`${userId}:${file}`).digest("hex").slice(0, 32);
      const now = new Date();
      const row = tx.insert(resume).values({ id, userId, title: name, content: JSON.stringify(content),
        configs: JSON.stringify([config]), activeConfigId: config.id, orderIndex: Math.min(position, 100_000),
        createdAt: now, updatedAt: now }).onConflictDoNothing().returning({ id: resume.id }).get();
      if (row) { position++; count++; }
    }
    return count;
  });
  console.log(`Seed account ready. Added ${inserted} resume(s).`);
}

seed().catch(error => {
  console.error("Seed failed:", error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
}).finally(() => sqlite.close());
