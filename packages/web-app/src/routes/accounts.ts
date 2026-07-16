// ──────────────────────────────────────────────
// Accounts API Routes
// ──────────────────────────────────────────────

import { Hono } from 'hono';
import { z } from 'zod';
import { getDb, execute, query } from '@vidautomate/core';
import { randomUUID } from 'node:crypto';

export const accountsRoutes = new Hono();

// GET /api/accounts — list all accounts with analytics
accountsRoutes.get('/', async (c) => {
  try {
    const accounts = await query<{
      id: string;
      platform: string;
      username: string;
      status: string;
      posts_today: number;
      followers: number;
      total_revenue: number;
    }>(
      `SELECT sa.id, sa.platform, sa.username, sa.status, sa.posts_today,
              COALESCE(aa.followers, 0) as followers,
              COALESCE(aa.total_revenue_usd, 0) as total_revenue
       FROM social_accounts sa
       LEFT JOIN (
         SELECT account_id, followers, total_revenue_usd
         FROM account_analytics
         WHERE (account_id, date) IN (
           SELECT account_id, MAX(date) FROM account_analytics GROUP BY account_id
         )
       ) aa ON sa.id = aa.account_id
       ORDER BY sa.created_at DESC`,
    );
    return c.json(accounts);
  } catch (err) {
    console.error('[accounts] Error listing accounts:', err);
    return c.json([]);
  }
});

// GET /api/accounts/:id — get single account
accountsRoutes.get('/:id', async (c) => {
  const { id } = c.req.param();
  try {
    const accounts = await query(
      `SELECT * FROM social_accounts WHERE id = ?`,
      { id },
    );
    if (accounts.length === 0) return c.json({ error: 'Account not found' }, 404);
    return c.json(accounts[0]);
  } catch (err) {
    console.error('[accounts] Error getting account:', err);
    return c.json({ error: 'Failed to get account' }, 500);
  }
});

// POST /api/accounts — register a new account
accountsRoutes.post('/', async (c) => {
  try {
    const body = await c.req.json();
    const schema = z.object({
      platform: z.enum(['tiktok', 'youtube_shorts', 'instagram_reels', 'facebook']),
      username: z.string().min(1).max(100),
      credentials: z.string().min(1),
    });
    const data = schema.parse(body);

    const id = randomUUID();
    await execute(
      `INSERT INTO social_accounts (id, platform, username, credentials, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', datetime('now'), datetime('now'))`,
      { id, platform: data.platform, username: data.username, credentials: data.credentials },
    );

    // Auto-create a schedule
    await execute(
      `INSERT INTO schedules (id, account_id, platform, posts_per_day, post_times, active, created_at, updated_at)
       VALUES (?, ?, ?, 3, '["08:00","14:00","20:00"]', 1, datetime('now'), datetime('now'))`,
      { id: randomUUID(), account_id: id, platform: data.platform },
    );

    return c.json({ id, platform: data.platform, username: data.username, status: 'active' }, 201);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return c.json({ error: 'Validation error', details: err.errors }, 400);
    }
    console.error('[accounts] Error creating account:', err);
    return c.json({ error: 'Failed to create account' }, 500);
  }
});

// PATCH /api/accounts/:id — update account
accountsRoutes.patch('/:id', async (c) => {
  const { id } = c.req.param();
  try {
    const body = await c.req.json();
    const allowed = ['status', 'username', 'credentials', 'posts_today', 'rate_limit_reset_at'];
    const updates: string[] = [];
    const params: Record<string, unknown> = { id };

    for (const key of allowed) {
      if (body[key] !== undefined) {
        updates.push(`${key} = ?`);
        params[key] = body[key];
      }
    }

    if (updates.length === 0) {
      return c.json({ error: 'No valid fields to update' }, 400);
    }

    updates.push("updated_at = datetime('now')");
    const sql = `UPDATE social_accounts SET ${updates.join(', ')} WHERE id = ?`;
    await execute(sql, params);

    return c.json({ success: true });
  } catch (err) {
    console.error('[accounts] Error updating account:', err);
    return c.json({ error: 'Failed to update account' }, 500);
  }
});