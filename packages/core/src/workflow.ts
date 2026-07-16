// ──────────────────────────────────────────────
// VidAutomate — Workflow Orchestrator
// Ties the video pipeline to social media posting.
// Generates a video, then posts it to a registered account.
// ──────────────────────────────────────────────

import { randomUUID } from 'node:crypto';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getDb, execute, query } from './db/client.js';
import type { DashboardMetrics } from './types.js';

export interface WorkflowJob {
  id: string;
  niche: string;
  topic: string;
  accountId: string;
  affiliateText?: string;
  status: 'queued' | 'generating' | 'posting' | 'complete' | 'failed';
  videoPath?: string;
  platformPostId?: string;
  platformPostUrl?: string;
  errorMessage?: string;
  cost_usd: number;
  created_at: string;
  updated_at: string;
}

export interface WorkflowOptions {
  /** Whether to burn captions into the video */
  burnCaptions?: boolean;
  /** Whether to add branding watermark */
  addBranding?: boolean;
  /** Use minimal mode (no API calls) */
  minimal?: boolean;
}

/**
 * Run the full workflow: generate a video, then post it.
 * Returns the workflow job with results.
 */
export async function runWorkflow(
  niche: string,
  topic: string,
  accountId: string,
  options: WorkflowOptions = {},
): Promise<WorkflowJob> {
  const jobId = randomUUID();
  const now = new Date().toISOString();

  // Create the workflow job record in the database
  await execute(
    `INSERT INTO posts (id, video_id, account_id, platform, status, created_at, updated_at)
     VALUES (?, ?, ?, 'pending', 'draft', datetime('now'), datetime('now'))`,
    { id: jobId, video_id: jobId, account_id: accountId, platform: 'tiktok' },
  );

  const job: WorkflowJob = {
    id: jobId,
    niche,
    topic,
    accountId,
    status: 'queued',
    cost_usd: 0,
    created_at: now,
    updated_at: now,
  };

  console.log(`\n🚀 Workflow [${jobId.slice(0, 8)}] Starting: "${topic}" (${niche})`);

  try {
    // ── Step 1: Generate Video ──────────────────────────────
    job.status = 'generating';
    console.log(`📹 Step 1: Generating video...`);

    // Dynamic import of the pipeline (so it's optional at boot)
    const { runPipeline } = await import('../../video-pipeline/src/pipeline.js');

    const pipelineResult = await runPipeline(niche, topic, {
      openaiApiKey: process.env.OPENAI_API_KEY,
      elevenlabsApiKey: process.env.ELEVENLABS_API_KEY,
      replicateApiToken: process.env.REPLICATE_API_TOKEN,
      burnCaptions: options.burnCaptions ?? true,
      addBranding: options.addBranding ?? true,
      minimal: options.minimal ?? true, // default to minimal for safety
      affiliateText: job.affiliateText,
    });

    if (!pipelineResult.video.success) {
      throw new Error(`Video generation failed: ${pipelineResult.video.error}`);
    }

    job.videoPath = pipelineResult.video.videoPath;
    job.cost_usd = 0.02; // estimated cost placeholder

    // Record the video in the database
    const videoId = randomUUID();
    const scriptId = randomUUID();

    await execute(
      `INSERT INTO videos (id, script_id, file_path, duration_seconds, status, cost_usd, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'ready', ?, datetime('now'), datetime('now'))`,
      {
        id: videoId,
        script_id: scriptId,
        file_path: pipelineResult.video.videoPath,
        duration_seconds: pipelineResult.video.duration,
        cost_usd: job.cost_usd,
      },
    );

    await execute(
      `INSERT INTO content_scripts (id, video_id, script_text, model, style, word_count, created_at)
       VALUES (?, ?, ?, 'gpt-4o-mini', ?, ?, datetime('now'))`,
      {
        id: scriptId,
        video_id: videoId,
        script_text: JSON.stringify(pipelineResult.script),
        style: niche,
        word_count: pipelineResult.script.scenes.reduce((sum, s) => sum + s.text.split(' ').length, 0),
      },
    );

    // Update the post record with the video reference
    await execute(
      `UPDATE posts SET video_id = ?, status = 'scheduled', updated_at = datetime('now') WHERE id = ?`,
      { video_id: videoId, id: jobId },
    );

    console.log(`   ✅ Video ready: ${pipelineResult.video.videoPath}`);

    // ── Step 2: Post to Social Media ────────────────────────
    job.status = 'posting';
    console.log(`📤 Step 2: Posting to account ${accountId}...`);

    const { SocialEngine } = await import('../../social-engine/src/index.js');
    const socialEngine = new SocialEngine();

    // Load account from database
    const accounts = await query<{ id: string; platform: string; username: string }>(
      `SELECT id, platform, username FROM social_accounts WHERE id = ?`,
      { id: accountId },
    );

    if (accounts.length === 0) {
      throw new Error(`Account ${accountId} not found in database`);
    }

    const dbAccount = accounts[0];
    socialEngine.registerAccount({
      id: dbAccount.id,
      platform: dbAccount.platform as any,
      displayName: dbAccount.username,
      handle: dbAccount.username,
      active: true,
      dailyPostLimit: 5,
      postsToday: 0,
      credentials: {},
      createdAt: new Date().toISOString(),
    });

    // Build caption from script
    const hashtags = pipelineResult.script.hashtags || [];
    const caption = `${pipelineResult.script.hook}\n\n${pipelineResult.script.scenes.map(s => s.text).join(' ')}\n\n${hashtags.map(h => `#${h}`).join(' ')}`;

    const postResult = await socialEngine.postNow(
      accountId,
      pipelineResult.video.videoPath,
      caption,
      hashtags,
      { affiliateLink: job.affiliateText },
    );

    if (!postResult.success) {
      throw new Error(`Posting failed: ${postResult.errorMessage}`);
    }

    job.platformPostId = postResult.platformPostId;
    job.platformPostUrl = postResult.postUrl;
    job.status = 'complete';

    // Update the post record
    await execute(
      `UPDATE posts SET status = 'posted', platform_post_id = ?, platform_post_url = ?, posted_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`,
      { platform_post_id: postResult.platformPostId, platform_post_url: postResult.postUrl, id: jobId },
    );

    console.log(`   ✅ Posted successfully! URL: ${postResult.postUrl}`);
    console.log(`🏁 Workflow complete.\n`);
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    job.status = 'failed';
    job.errorMessage = errorMessage;

    await execute(
      `UPDATE posts SET status = 'failed', error_message = ?, updated_at = datetime('now') WHERE id = ?`,
      { error_message: errorMessage, id: jobId },
    );

    console.error(`❌ Workflow failed: ${errorMessage}\n`);
  }

  job.updated_at = new Date().toISOString();
  return job;
}

/**
 * Get the workflow status for the dashboard.
 */
export async function getWorkflowMetrics(): Promise<Partial<DashboardMetrics>> {
  try {
    // Recent workflow jobs
    const recentJobs = await query<{
      id: string;
      topic: string;
      status: string;
      created_at: string;
      posted_at: string;
      platform_post_url: string;
    }>(
      `SELECT p.id, 'workflow' as topic, p.status, p.created_at, p.posted_at, p.platform_post_url
       FROM posts p
       WHERE p.created_at >= datetime('now', '-7 days')
       ORDER BY p.created_at DESC
       LIMIT 20`,
    );

    return {
      recent_posts: recentJobs.map(j => ({
        id: j.id,
        status: j.status,
        scheduled_at: j.created_at,
        platform_post_url: j.platform_post_url,
        video_file_path: '',
        platform_username: '',
      })),
    };
  } catch {
    return {};
  }
}