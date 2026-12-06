import { reconcilePdfFiles } from "../apps/api/lib/pdf-service";
import { sqlite } from "../apps/api/db";
reconcilePdfFiles();
sqlite.close();
