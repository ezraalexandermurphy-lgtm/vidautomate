// ──────────────────────────────────────────────
// Videos API Routes
// ──────────────────────────────────────────────

import { Hono } from 'hono';
import { z } from 'zod';
import { getDb, execute, query } from '@vidautomate/core';
import { randomUUID } from 'node:crypto';

export const videosRoutes = new Hono();

// GET /api/videos — list all videos
videosRoutes.get('/', async (c) => {
  try {
    const videos = await query(
      `SELECT v.*, cs.script_text, cs.word_count, cs.model, cs.style
       FROM videos v
       LEFT JOIN content_scripts cs ON v.script_id = cs.id
       ORDER BY v.created_at DESC
       LIMIT 50`,
    );
    return c.json(videos);
  } catch (err) {
    console.error('[videos] Error listing videos:', err);
    return c.json({ error: 'Failed to list videos' }, 500);
  }
});

// GET /api/videos/:id — get single video
videosRoutes.get('/:id', async (c) => {
  const { id } = c.req.param();
  try {
    const videos = await query(
      `SELECT v.*, cs.script_text, cs.word_count, cs.model, cs.style
       FROM videos v
       LEFT JOIN content_scripts cs ON v.script_id = cs.id
       WHERE v.id = ?`,
      { id },
    );
    if (videos.length === 0) return c.json({ error: 'Video not found' }, 404);
    return c.json(videos[0]);
  } catch (err) {
    console.error('[videos] Error getting video:', err);
    return c.json({ error: 'Failed to get video' }, 500);
  }
});

// POST /api/videos — create a new video generation job
videosRoutes.post('/', async (c) => {
  try {
    const body = await c.req.json();
    const schema = z.object({
      topic: z.string().min(1).max(500),
      style: z.string().default('informative'),
      voice_model: z.string().optional(),
    });
    const data = schema.parse(body);

    const videoId = randomUUID();
    const scriptId = randomUUID();

    // Create the video record
    await execute(
      `INSERT INTO videos (id, script_id, status, cost_usd, created_at, updated_at)
       VALUES (?, ?, 'pending', 0.0, datetime('now'), datetime('now'))`,
      { id: videoId, script_id: scriptId },
    );

    // Create an initial script placeholder
    await execute(
      `INSERT INTO content_scripts (id, video_id, script_text, model, style, word_count, created_at)
       VALUES (?, ?, ?, 'pending', ?, 0, datetime('now'))`,
      { id: scriptId, video_id: videoId, script_text: data.topic, style: data.style },
    );

    return c.json({ id: videoId, script_id: scriptId, status: 'pending' }, 201);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return c.json({ error: 'Validation error', details: err.errors }, 400);
    }
    console.error('[videos] Error creating video:', err);
    return c.json({ error: 'Failed to create video' }, 500);
  }
});

// PATCH /api/videos/:id — update video status/results
videosRoutes.patch('/:id', async (c) => {
  const { id } = c.req.param();
  try {
    const body = await c.req.json();
    const allowed = ['status', 'file_path', 'duration_seconds', 'voice_model', 'error_message', 'cost_usd'];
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
    const sql = `UPDATE videos SET ${updates.join(', ')} WHERE id = ?`;
    await execute(sql, params);

    return c.json({ success: true });
  } catch (err) {
    console.error('[videos] Error updating video:', err);
    return c.json({ error: 'Failed to update video' }, 500);
  }
});