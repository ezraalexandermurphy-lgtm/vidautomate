// ──────────────────────────────────────────────
// Scheduler API Routes
// ──────────────────────────────────────────────

import { Hono } from 'hono';
import { z } from 'zod';
import { getDb, execute, query } from '@vidautomate/core';
import { randomUUID } from 'node:crypto';

export const schedulerRoutes = new Hono();

// GET /api/scheduler/schedules — list all schedules
schedulerRoutes.get('/schedules', async (c) => {
  try {
    const schedules = await query(
      `SELECT s.*, sa.username, sa.platform as account_platform
       FROM schedules s
       JOIN social_accounts sa ON s.account_id = sa.id
       ORDER BY s.created_at DESC`,
    );
    return c.json(schedules);
  } catch (err) {
    console.error('[scheduler] Error listing schedules:', err);
    return c.json([]);
  }
});

// POST /api/scheduler/schedules — create a schedule
schedulerRoutes.post('/schedules', async (c) => {
  try {
    const body = await c.req.json();
    const schema = z.object({
      account_id: z.string().uuid(),
      platform: z.enum(['tiktok', 'youtube_shorts', 'instagram_reels', 'facebook']),
      posts_per_day: z.number().int().min(1).max(24).default(3),
      post_times: z.array(z.string()).default(['08:00', '14:00', '20:00']),
    });
    const data = schema.parse(body);

    const id = randomUUID();
    await execute(
      `INSERT INTO schedules (id, account_id, platform, posts_per_day, post_times, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, datetime('now'), datetime('now'))`,
      {
        id,
        account_id: data.account_id,
        platform: data.platform,
        posts_per_day: data.posts_per_day,
        post_times: JSON.stringify(data.post_times),
      },
    );

    return c.json({ id, ...data }, 201);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return c.json({ error: 'Validation error', details: err.errors }, 400);
    }
    console.error('[scheduler] Error creating schedule:', err);
    return c.json({ error: 'Failed to create schedule' }, 500);
  }
});

// PATCH /api/scheduler/schedules/:id — update a schedule
schedulerRoutes.patch('/schedules/:id', async (c) => {
  const { id } = c.req.param();
  try {
    const body = await c.req.json();
    const allowed = ['posts_per_day', 'post_times', 'active'];
    const updates: string[] = [];
    const params: Record<string, unknown> = { id };

    for (const key of allowed) {
      if (body[key] !== undefined) {
        if (key === 'post_times') {
          updates.push(`${key} = ?`);
          params[key] = JSON.stringify(body[key]);
        } else {
          updates.push(`${key} = ?`);
          params[key] = body[key];
        }
      }
    }

    if (updates.length === 0) {
      return c.json({ error: 'No valid fields to update' }, 400);
    }

    updates.push("updated_at = datetime('now')");
    const sql = `UPDATE schedules SET ${updates.join(', ')} WHERE id = ?`;
    await execute(sql, params);

    return c.json({ success: true });
  } catch (err) {
    console.error('[scheduler] Error updating schedule:', err);
    return c.json({ error: 'Failed to update schedule' }, 500);
  }
});

// GET /api/scheduler/next-runs — get next scheduled post times
schedulerRoutes.get('/next-runs', async (c) => {
  try {
    const schedules = await query<{
      id: string;
      account_id: string;
      platform: string;
      posts_per_day: number;
      post_times: string;
      username: string;
    }>(
      `SELECT s.id, s.account_id, s.platform, s.posts_per_day, s.post_times, sa.username
       FROM schedules s
       JOIN social_accounts sa ON s.account_id = sa.id
       WHERE s.active = 1`,
    );

    const now = new Date();
    const nextRuns = schedules.map((s) => {
      const times: string[] = JSON.parse(s.post_times);
      const nextTimes = times
        .map((t) => {
          const [h, m] = t.split(':').map(Number);
          const d = new Date(now);
          d.setUTCHours(h, m, 0, 0);
          if (d <= now) d.setUTCDate(d.getUTCDate() + 1);
          return d.toISOString();
        })
        .sort();

      return {
        schedule_id: s.id,
        account_id: s.account_id,
        platform: s.platform,
        username: s.username,
        posts_per_day: s.posts_per_day,
        next_post_time: nextTimes[0] ?? null,
        all_today_times: times,
      };
    });

    return c.json(nextRuns);
  } catch (err) {
    console.error('[scheduler] Error getting next runs:', err);
    return c.json([]);
  }
});