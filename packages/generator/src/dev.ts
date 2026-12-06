import { unsafeCompile } from "./index.js";
import mockResume from "./mocks/mockResume.js";
import path from "node:path";

async function dev() {
  console.log("🚀 Starting dev compilation...");
  const outputPath = path.join(process.cwd(), "output", "resume.pdf");
  
  try {
    await unsafeCompile(mockResume, { outputPath });
    console.log(`✅ Resume successfully compiled to: ${outputPath}`);
  } catch (error) {
    console.error("❌ Compilation failed:", error);
  }
}

dev();
