// ──────────────────────────────────────────────
// VidAutomate — Database Seed Script
// Populates the database with sample data for
// development and testing.
// ──────────────────────────────────────────────

import { execute } from './client.js';
import { randomUUID } from 'node:crypto';

async function seed() {
  console.log('[seed] Seeding sample data...');

  // Create a sample social account
  const accountId = randomUUID();
  await execute(
    `INSERT OR IGNORE INTO social_accounts (id, platform, username, credentials, status)
     VALUES (?, 'tiktok', 'vidautomate_demo', 'encrypted_demo_token', 'active')`,
    { id: accountId, platform: 'tiktok', username: 'vidautomate_demo', credentials: 'encrypted_demo_token', status: 'active' },
  );

  // Create a sample schedule
  await execute(
    `INSERT OR IGNORE INTO schedules (id, account_id, platform, posts_per_day, post_times)
     VALUES (?, ?, 'tiktok', 3, '["08:00","14:00","20:00"]')`,
    { id: randomUUID(), account_id: accountId },
  );

  // Create sample config
  await execute(
    `INSERT OR IGNORE INTO system_config (key, value, description)
     VALUES ('seeded', 'true', 'Indicates sample data has been loaded')`,
  );

  console.log(`[seed] Done. Account ID: ${accountId}`);
}

seed().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});