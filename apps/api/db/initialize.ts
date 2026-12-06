import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";

// Old releases executed the first SQL file without a migration journal.
// Baseline only an exact schema match, preserving all existing user data.
export function initializeDatabase(sqlite: Database.Database, migrationsFolder: string) {
  const migrations = readMigrationFiles({ migrationsFolder });
  const tables = sqlite.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != '__drizzle_migrations' ORDER BY name").all();
  const journal = sqlite.prepare("SELECT name FROM sqlite_master WHERE name = '__drizzle_migrations'").get();
  const journalCount = journal
    ? (sqlite.prepare('SELECT count(*) AS count FROM __drizzle_migrations').get() as { count: number }).count
    : 0;
  if (tables.length && !journalCount) {
    const reference = new Database(":memory:");
    try {
      for (const sql of migrations[0].sql) reference.exec(sql);
      const expected = reference.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
      if (JSON.stringify(tables) !== JSON.stringify(expected)) {
        throw new Error("Untracked database schema differs from the legacy baseline. Back up the database and reconcile its schema before migrating.");
      }
      sqlite.transaction(() => {
        sqlite.exec('CREATE TABLE IF NOT EXISTS __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)');
        sqlite.prepare('INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)').run(migrations[0].hash, migrations[0].folderMillis);
      })();
    } finally {
      reference.close();
    }
  }
  migrate(drizzle(sqlite), { migrationsFolder });
}
