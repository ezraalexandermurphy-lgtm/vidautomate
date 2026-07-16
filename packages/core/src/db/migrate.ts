// ──────────────────────────────────────────────
// VidAutomate — Database Migration Runner
// ──────────────────────────────────────────────
// Usage: bun run src/db/migrate.ts
// Reads TURSO_DATABASE_URL and TURSO_AUTH_TOKEN from env.

import { getDb, execute } from './client.js';
import { CREATE_TABLES_SQL, DEFAULT_CONFIG, SCHEMA_VERSION } from './schema.js';

async function migrate() {
  console.log(`[migrate] Running schema v${SCHEMA_VERSION}...`);

  const db = getDb();

  // Run the full CREATE TABLE / INDEX script
  // SQLite ignores "IF NOT EXISTS" for existing tables
  const statements = CREATE_TABLES_SQL
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0);

  for (const stmt of statements) {
    try {
      await execute(stmt + ';');
    } catch (err) {
      console.error(`[migrate] Error running statement:\n  ${stmt.slice(0, 120)}...`);
      throw err;
    }
  }

  // Insert default config values (idempotent — uses INSERT OR IGNORE)
  for (const [key, value] of Object.entries(DEFAULT_CONFIG)) {
    await execute(
      `INSERT OR IGNORE INTO system_config (key, value, description, updated_at)
       VALUES (?, ?, ?, datetime('now'))`,
      { key, value, description: `Auto-generated default for ${key}` },
    );
  }

  console.log('[migrate] Schema applied successfully.');
}

migrate().catch((err) => {
  console.error('[migrate] Failed:', err);
  process.exit(1);
});