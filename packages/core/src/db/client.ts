// ──────────────────────────────────────────────
// VidAutomate — Database Client
// Wraps @libsql/client for Turso connectivity.
// ──────────────────────────────────────────────

import { createClient } from '@libsql/client';

export interface DbConfig {
  url: string;
  authToken?: string;
}

let db: ReturnType<typeof createClient> | null = null;

/**
 * Get or initialize the database client.
 * Reads from environment variables by default:
 *   TURSO_DATABASE_URL — the Turso DB URL
 *   TURSO_AUTH_TOKEN   — optional auth token for remote DBs
 */
export function getDb(config?: DbConfig) {
  if (db) return db;

  const url = config?.url ?? process.env.TURSO_DATABASE_URL ?? 'file:./vidautomate.db';
  const authToken = config?.authToken ?? process.env.TURSO_AUTH_TOKEN;

  db = createClient(
    url.startsWith('file:') || url.startsWith('http')
      ? { url, authToken }
      : { url, authToken },
  );

  return db;
}

/**
 * Execute a SQL statement and return rows.
 */
export async function query<T = Record<string, unknown>>(
  sql: string,
  params?: Record<string, unknown>,
): Promise<T[]> {
  const client = getDb();
  const result = await client.execute({ sql, args: params ?? {} });
  return result.rows as unknown as T[];
}

/**
 * Execute a single SQL statement (INSERT/UPDATE/DELETE).
 */
export async function execute(
  sql: string,
  params?: Record<string, unknown>,
): Promise<{ rowsAffected: number; lastInsertRowid: number | undefined }> {
  const client = getDb();
  const result = await client.execute({ sql, args: params ?? {} });
  return {
    rowsAffected: result.rowsAffected,
    lastInsertRowid: result.lastInsertRowid as number | undefined,
  };
}

/**
 * Execute multiple statements as a batch.
 */
export async function batch(sqls: string[]) {
  const client = getDb();
  const results = [];
  for (const sql of sqls) {
    if (sql.trim()) {
      results.push(await client.execute(sql));
    }
  }
  return results;
}

export { createClient }; // re-export for tests