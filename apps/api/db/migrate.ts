import { fileURLToPath } from "node:url";
import { sqlite } from "./index";
import { initializeDatabase } from "./initialize";

initializeDatabase(sqlite, fileURLToPath(new URL("../../../drizzle", import.meta.url)));
console.log("Database migrations completed successfully.");
sqlite.close();
