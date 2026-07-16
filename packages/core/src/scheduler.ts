// ──────────────────────────────────────────────
// VidAutomate — Scheduler / Cron Runner
// Runs the video generation + posting cycle on a
// configurable schedule. Designed to be started
// as a background service alongside the web app.
// ──────────────────────────────────────────────

import { query } from './db/client.js';
import { runWorkflow } from './workflow.js';

export interface SchedulerConfig {
  /** Interval between scheduler ticks (ms) */
  tickIntervalMs: number;
  /** Max videos to generate per tick */
  maxPerTick: number;
  /** Whether to run in minimal mode (no API calls) */
  minimal: boolean;
}

export const DEFAULT_SCHEDULER_CONFIG: SchedulerConfig = {
  tickIntervalMs: 60 * 60 * 1000, // Check every hour
  maxPerTick: 1, // One video per tick by default
  minimal: true, // Safe default — no external API calls
};

let schedulerInterval: ReturnType<typeof setInterval> | null = null;
let isRunning = false;

/**
 * Get the next pending content from the schedule.
 * Checks active schedules and finds accounts due for posting.
 */
export async function getNextScheduledJob(): Promise<{
  niche: string;
  topic: string;
  accountId: string;
} | null> {
  try {
    // Find active schedules with accounts
    const schedules = await query<{
      schedule_id: string;
      account_id: string;
      platform: string;
      posts_per_day: number;
      post_times: string;
    }>(
      `SELECT s.id as schedule_id, s.account_id, s.platform, s.posts_per_day, s.post_times
       FROM schedules s
       JOIN social_accounts sa ON s.account_id = sa.id
       WHERE s.active = 1 AND sa.status = 'active'
       LIMIT 1`,
    );

    if (schedules.length === 0) {
      return null;
    }

    const schedule = schedules[0];
    const postTimes: string[] = JSON.parse(schedule.post_times);

    // Check if we're near a scheduled post time
    const now = new Date();
    const currentHour = now.getUTCHours();
    const currentMin = now.getUTCMinutes();
    const currentTime = `${String(currentHour).padStart(2, '0')}:${String(currentMin).padStart(2, '0')}`;

    // Find if any post time is within the next hour
    const nextTime = postTimes.find((t) => {
      const [h, m] = t.split(':').map(Number);
      const timeMinutes = h * 60 + m;
      const nowMinutes = currentHour * 60 + currentMin;
      return timeMinutes > nowMinutes && timeMinutes <= nowMinutes + 60;
    });

    if (!nextTime) {
      return null; // Not in a posting window
    }

    // Also check how many posts were made today for this account
    const todayPosts = await query<{ count: number }>(
      `SELECT COUNT(*) as count FROM posts
       WHERE account_id = ? AND status = 'posted'
       AND date(posted_at) = date('now')`,
      { account_id: schedule.account_id },
    );

    const postsToday = todayPosts[0]?.count ?? 0;
    if (postsToday >= schedule.posts_per_day) {
      return null; // Already posted enough today
    }

    // Pick a random niche and topic
    const niches = ['tech-facts', 'fitness-tips', 'psychology-facts', 'money-tips', 'life-hacks'];
    const niche = niches[Math.floor(Math.random() * niches.length)];
    const topics: Record<string, string[]> = {
      'tech-facts': ['AI breakthroughs', 'Quantum computing', 'Cybersecurity tips', 'Space exploration', 'Programming myths'],
      'fitness-tips': ['Quick home workouts', 'Nutrition basics', 'Stretching routines', 'Posture correction', 'Sleep optimization'],
      'psychology-facts': ['Memory hacks', 'Emotional intelligence', 'Habit formation', 'Decision making', 'Social dynamics'],
      'money-tips': ['Saving strategies', 'Investment basics', 'Side hustle ideas', 'Budgeting tips', 'Passive income'],
      'life-hacks': ['Productivity systems', 'Time management', 'Organization tips', 'Learning faster', 'Morning routines'],
    };

    const topicList = topics[niche] || topics['tech-facts'];
    const topic = topicList[Math.floor(Math.random() * topicList.length)];

    return {
      niche,
      topic,
      accountId: schedule.account_id,
    };
  } catch (err) {
    console.error('[scheduler] Error getting next job:', err);
    return null;
  }
}

/**
 * Scheduler tick: check schedules and run workflows for due jobs.
 */
export async function schedulerTick(config: SchedulerConfig = DEFAULT_SCHEDULER_CONFIG): Promise<{
  ran: number;
  failed: number;
}> {
  if (isRunning) {
    console.log('[scheduler] Tick skipped — already running');
    return { ran: 0, failed: 0 };
  }

  isRunning = true;
  let ran = 0;
  let failed = 0;

  try {
    console.log(`[scheduler] Tick started at ${new Date().toISOString()}`);

    for (let i = 0; i < config.maxPerTick; i++) {
      const job = await getNextScheduledJob();
      if (!job) {
        console.log('[scheduler] No pending jobs');
        break;
      }

      console.log(`[scheduler] Running workflow: "${job.topic}" (${job.niche}) → account ${job.accountId}`);
      const result = await runWorkflow(job.niche, job.topic, job.accountId, {
        minimal: config.minimal,
      });

      if (result.status === 'complete') {
        ran++;
        console.log(`[scheduler] ✅ Workflow ${result.id.slice(0, 8)} completed`);
      } else {
        failed++;
        console.log(`[scheduler] ❌ Workflow ${result.id.slice(0, 8)} failed: ${result.errorMessage}`);
      }
    }
  } catch (err) {
    console.error('[scheduler] Tick error:', err);
  } finally {
    isRunning = false;
  }

  console.log(`[scheduler] Tick done: ${ran} ran, ${failed} failed`);
  return { ran, failed };
}

/**
 * Start the scheduler background loop.
 */
export function startScheduler(config: SchedulerConfig = DEFAULT_SCHEDULER_CONFIG): void {
  if (schedulerInterval) {
    console.log('[scheduler] Already running');
    return;
  }

  console.log(`[scheduler] Starting (tick every ${config.tickIntervalMs / 1000}s, max ${config.maxPerTick}/tick)`);

  // Run one tick immediately
  schedulerTick(config);

  // Then run on interval
  schedulerInterval = setInterval(() => schedulerTick(config), config.tickIntervalMs);

  // Allow the process to exit even if the interval is still running
  if (schedulerInterval.unref) {
    schedulerInterval.unref();
  }
}

/**
 * Stop the scheduler background loop.
 */
export function stopScheduler(): void {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
    console.log('[scheduler] Stopped');
  }
}