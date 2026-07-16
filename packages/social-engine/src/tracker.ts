/**
 * Post Tracker - Tracks post status, view counts, and engagement metrics.
 * Provides a unified interface for querying post results across all platforms.
 */

import type { SocialAccount, PostJob, PostResult, PostStatus, EngagementMetrics, SocialPlatform } from './types.ts';
import { getConnector } from './platforms/index.ts';

/** In-memory store for post results (would be backed by the database in production) */
const postResults = new Map<string, PostResult>();
const engagementCache = new Map<string, EngagementMetrics>();
const postJobs = new Map<string, PostJob>();

/**
 * Record a post result after a successful or failed upload.
 */
export function recordPostResult(result: PostResult): void {
  postResults.set(result.jobId, result);
}

/**
 * Get the result for a specific post job.
 */
export function getPostResult(jobId: string): PostResult | undefined {
  return postResults.get(jobId);
}

/**
 * Register a post job for tracking.
 */
export function registerPostJob(job: PostJob): void {
  postJobs.set(job.id, job);
}

/**
 * Update the status of a post job.
 */
export function updatePostStatus(jobId: string, status: PostStatus, errorMessage?: string): void {
  const job = postJobs.get(jobId);
  if (job) {
    job.status = status;
    if (errorMessage) {
      job.errorMessage = errorMessage;
    }
  }
}

/**
 * Get all post jobs for an account.
 */
export function getJobsForAccount(accountId: string): PostJob[] {
  return Array.from(postJobs.values()).filter((j) => j.accountId === accountId);
}

/**
 * Get all post jobs with a specific status.
 */
export function getJobsByStatus(status: PostStatus): PostJob[] {
  return Array.from(postJobs.values()).filter((j) => j.status === status);
}

/**
 * Fetch fresh engagement metrics from the platform and cache them.
 */
export async function refreshEngagement(
  platformPostId: string,
  account: SocialAccount,
): Promise<EngagementMetrics | null> {
  try {
    const connector = getConnector(account.platform);
    const credentials = account.credentials as unknown as Record<string, unknown>;
    const metrics = await connector.getEngagement(platformPostId, credentials);

    if (metrics) {
      engagementCache.set(platformPostId, metrics);
    }

    return metrics;
  } catch (err) {
    console.error(`Failed to refresh engagement for ${platformPostId}:`, err);
    return null;
  }
}

/**
 * Get cached engagement metrics, optionally refreshing if stale.
 */
export async function getEngagement(
  platformPostId: string,
  account: SocialAccount,
  maxAgeMs: number = 3600000, // 1 hour default
): Promise<EngagementMetrics | null> {
  const cached = engagementCache.get(platformPostId);

  if (cached) {
    const age = Date.now() - new Date(cached.fetchedAt).getTime();
    if (age < maxAgeMs) {
      return cached;
    }
  }

  // Stale or missing — refresh
  return refreshEngagement(platformPostId, account);
}

/**
 * Get the aggregate engagement metrics across all posts for an account.
 */
export async function getAggregateEngagement(
  accountId: string,
  accounts: Map<string, SocialAccount>,
  maxAgeMs?: number,
): Promise<{
  totalViews: number;
  totalLikes: number;
  totalComments: number;
  totalShares: number;
  postCount: number;
}> {
  const jobs = getJobsForAccount(accountId);
  let totalViews = 0;
  let totalLikes = 0;
  let totalComments = 0;
  let totalShares = 0;
  let postCount = 0;

  for (const job of jobs) {
    const result = getPostResult(job.id);
    if (!result?.platformPostId) continue;

    const account = accounts.get(accountId);
    if (!account) continue;

    const metrics = await getEngagement(result.platformPostId, account, maxAgeMs);
    if (metrics) {
      totalViews += metrics.views;
      totalLikes += metrics.likes;
      totalComments += metrics.comments;
      totalShares += metrics.shares;
      postCount++;
    }
  }

  return {
    totalViews,
    totalLikes,
    totalComments,
    totalShares,
    postCount,
  };
}

/**
 * Get posts that are due for engagement refresh.
 * Returns post job IDs where last fetch is older than the given threshold.
 */
export function getPostsDueForRefresh(
  maxAgeMs: number = 3600000,
): Array<{ jobId: string; platformPostId: string; accountId: string }> {
  const due: Array<{ jobId: string; platformPostId: string; accountId: string }> = [];
  const now = Date.now();

  for (const [jobId, job] of postJobs) {
    if (job.status !== 'posted') continue;

    const result = postResults.get(jobId);
    if (!result?.platformPostId) continue;

    const cached = engagementCache.get(result.platformPostId);
    if (!cached) {
      due.push({ jobId, platformPostId: result.platformPostId, accountId: job.accountId });
      continue;
    }

    const age = now - new Date(cached.fetchedAt).getTime();
    if (age > maxAgeMs) {
      due.push({ jobId, platformPostId: result.platformPostId, accountId: job.accountId });
    }
  }

  return due;
}

/**
 * Clear all tracking data (useful for testing).
 */
export function resetTracker(): void {
  postResults.clear();
  engagementCache.clear();
  postJobs.clear();
}
