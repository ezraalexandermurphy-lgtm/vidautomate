/**
 * Rate Limiter - Platform-specific rate limiting
 * Prevents accounts from being flagged/banned by enforcing safe posting limits.
 */

import type { RateLimitConfig, SocialAccount, SocialPlatform } from './types.ts';
import { DEFAULT_RATE_LIMITS } from './types.ts';

/** Tracks recent post timestamps per account */
const postHistory = new Map<string, number[]>();

/** Cooldown state per account */
const cooldownState = new Map<string, { until: number; reason: string }>();

/**
 * Check if a post is allowed for the given account.
 * Returns { allowed: true } or { allowed: false, reason: string }
 */
export function checkRateLimit(
  account: SocialAccount,
): { allowed: boolean; reason?: string } {
  const config = account.rateLimit ?? DEFAULT_RATE_LIMITS[account.platform];
  const accountKey = `${account.platform}:${account.id}`;
  const now = Date.now();

  // Check cooldown
  const cooldown = cooldownState.get(accountKey);
  if (cooldown && now < cooldown.until) {
    const remainingSec = Math.ceil((cooldown.until - now) / 1000);
    return {
      allowed: false,
      reason: `Account in cooldown for ${remainingSec}s: ${cooldown.reason}`,
    };
  }

  // Get recent posts within the min interval window
  const history = postHistory.get(accountKey) ?? [];
  const windowStart = now - config.minIntervalSeconds * 1000;
  const recentPosts = history.filter((t) => t > windowStart);

  // Check min interval
  if (recentPosts.length > 0) {
    const lastPost = Math.max(...recentPosts);
    const elapsed = (now - lastPost) / 1000;
    if (elapsed < config.minIntervalSeconds) {
      const waitSec = Math.ceil(config.minIntervalSeconds - elapsed);
      return {
        allowed: false,
        reason: `Minimum interval not met. Wait ${waitSec}s since last post.`,
      };
    }
  }

  // Check hourly limit
  const hourlyWindow = now - 3600 * 1000;
  const hourlyPosts = history.filter((t) => t > hourlyWindow);
  if (hourlyPosts.length >= config.maxHourly) {
    return {
      allowed: false,
      reason: `Hourly limit reached (${config.maxHourly}/hour).`,
    };
  }

  // Check daily limit
  const dailyWindow = now - 86400 * 1000;
  const dailyPosts = history.filter((t) => t > dailyWindow);
  if (dailyPosts.length >= config.maxDaily) {
    return {
      allowed: false,
      reason: `Daily limit reached (${config.maxDaily}/day).`,
    };
  }

  return { allowed: true };
}

/**
 * Record that a post was made for rate limit tracking.
 * Triggers cooldown if the consecutive post threshold is reached.
 */
export function recordPost(
  account: SocialAccount,
): void {
  const accountKey = `${account.platform}:${account.id}`;
  const config = account.rateLimit ?? DEFAULT_RATE_LIMITS[account.platform];
  const now = Date.now();

  // Add to history
  const history = postHistory.get(accountKey) ?? [];
  history.push(now);
  postHistory.set(accountKey, history);

  // Check cooldown threshold
  const dailyWindow = now - 86400 * 1000;
  const recentPosts = history.filter((t) => t > dailyWindow);

  if (recentPosts.length >= config.cooldownAfterCount) {
    cooldownState.set(accountKey, {
      until: now + config.cooldownDurationSeconds * 1000,
      reason: `Cooldown triggered after ${config.cooldownAfterCount} posts in 24h period`,
    });
  }

  // Cleanup old entries (> 7 days)
  const weekAgo = now - 7 * 86400 * 1000;
  const cleaned = history.filter((t) => t > weekAgo);
  postHistory.set(accountKey, cleaned);
}

/**
 * Reset all rate limit tracking (useful for testing).
 */
export function resetRateLimits(): void {
  postHistory.clear();
  cooldownState.clear();
}

/**
 * Get the next available post time for an account.
 * Returns the earliest timestamp (ms since epoch) when posting is allowed.
 */
export function getNextAvailableTime(account: SocialAccount): number {
  const config = account.rateLimit ?? DEFAULT_RATE_LIMITS[account.platform];
  const accountKey = `${account.platform}:${account.id}`;
  const now = Date.now();

  // Check cooldown
  const cooldown = cooldownState.get(accountKey);
  if (cooldown && now < cooldown.until) {
    return cooldown.until;
  }

  // Check interval
  const history = postHistory.get(accountKey) ?? [];
  let earliest = now;

  if (history.length > 0) {
    const lastPost = Math.max(...history);
    const nextAllowed = lastPost + config.minIntervalSeconds * 1000;
    if (nextAllowed > earliest) {
      earliest = nextAllowed;
    }
  }

  return earliest;
}
