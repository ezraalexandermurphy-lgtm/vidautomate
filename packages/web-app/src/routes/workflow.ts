// ──────────────────────────────────────────────
// Workflow API Routes
// ──────────────────────────────────────────────

import { Hono } from 'hono';
import { z } from 'zod';
import { query } from '../../core/src/db/client.js';
import { runWorkflow, getWorkflowMetrics, schedulerTick, getNextScheduledJob } from '../../core/src/workflow.js';

export const workflowRoutes = new Hono();

// POST /api/workflow/run — trigger a full generate+post workflow
workflowRoutes.post('/run', async (c) => {
  try {
    const body = await c.req.json();
    const schema = z.object({
      niche: z.string().default('tech-facts'),
      topic: z.string().min(1).max(200),
      account_id: z.string().uuid(),
      affiliate_text: z.string().optional(),
      minimal: z.boolean().default(true),
    });
    const data = schema.parse(body);

    const result = await runWorkflow(data.niche, data.topic, data.account_id, {
      minimal: data.minimal,
    });

    return c.json(result, result.status === 'complete' ? 200 : 202);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return c.json({ error: 'Validation error', details: err.errors }, 400);
    }
    console.error('[workflow] Error running workflow:', err);
    return c.json({ error: 'Failed to run workflow' }, 500);
  }
});

// POST /api/workflow/tick — manually trigger the scheduler tick
workflowRoutes.post('/tick', async (c) => {
  try {
    const result = await schedulerTick();
    return c.json(result);
  } catch (err) {
    console.error('[workflow] Error running scheduler tick:', err);
    return c.json({ error: 'Scheduler tick failed' }, 500);
  }
});

// GET /api/workflow/next-job — preview the next scheduled job
workflowRoutes.get('/next-job', async (c) => {
  try {
    const job = await getNextScheduledJob();
    return c.json(job ?? { message: 'No pending jobs' });
  } catch (err) {
    console.error('[workflow] Error getting next job:', err);
    return c.json({ error: 'Failed to get next job' }, 500);
  }
});

// GET /api/workflow/jobs — list recent workflow jobs
workflowRoutes.get('/jobs', async (c) => {
  try {
    const jobs = await query(
      `SELECT p.id, p.status, p.platform, p.scheduled_at, p.posted_at, p.platform_post_url, p.error_message,
              sa.username as account_username
       FROM posts p
       LEFT JOIN social_accounts sa ON p.account_id = sa.id
       ORDER BY p.created_at DESC
       LIMIT 20`,
    );
    return c.json(jobs);
  } catch (err) {
    console.error('[workflow] Error listing jobs:', err);
    return c.json([]);
  }
});