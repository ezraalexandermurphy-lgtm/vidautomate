/**
 * Scheduler - Optimal posting time selection and schedule management.
 * Selects the best times to post per platform based on engagement patterns.
 */

import type { SocialPlatform, ScheduleEntry, PostJob } from './types.ts';
import { DEFAULT_RATE_LIMITS } from './types.ts';

/**
 * Optimal posting times by platform (based on general engagement research).
 * Times are in UTC — the system should convert to the target audience's timezone.
 *
 * Sources: Later, HubSpot, SproutSocial general best-posting-time research (2024–2025).
 */
export const OPTIMAL_TIMES: Record<SocialPlatform, Record<number, string[]>> = {
  tiktok: {
    0: ['07:00', '10:00', '19:00'],  // Sunday
    1: ['06:00', '10:00', '22:00'],  // Monday
    2: ['09:00', '14:00', '23:00'],  // Tuesday
    3: ['07:00', '10:00', '22:00'],  // Wednesday
    4: ['09:00', '15:00', '20:00'],  // Thursday
    5: ['05:00', '09:00', '14:00'],  // Friday
    6: ['11:00', '15:00', '19:00'],  // Saturday
  },
  youtube: {
    0: ['09:00', '14:00'],
    1: ['14:00', '16:00'],
    2: ['14:00', '16:00'],
    3: ['14:00', '16:00'],
    4: ['12:00', '15:00'],
    5: ['12:00', '15:00'],
    6: ['09:00', '11:00'],
  },
  instagram: {
    0: ['10:00', '13:00', '15:00'],
    1: ['11:00', '13:00', '18:00'],
    2: ['09:00', '13:00', '16:00'],
    3: ['10:00', '14:00', '17:00'],
    4: ['11:00', '14:00', '19:00'],
    5: ['09:00', '12:00', '14:00'],
    6: ['10:00', '12:00', '16:00'],
  },
  facebook: {
    0: ['09:00', '12:00'],
    1: ['08:00', '10:00', '12:00'],
    2: ['09:00', '11:00', '13:00'],
    3: ['08:00', '10:00', '14:00'],
    4: ['09:00', '11:00', '15:00'],
    5: ['08:00', '10:00', '13:00'],
    6: ['09:00', '11:00'],
  },
};

/**
 * Find the next optimal posting slot for a platform, starting from a given time.
 * Returns an ISO timestamp string.
 */
export function getNextOptimalSlot(
  platform: SocialPlatform,
  fromTime: Date = new Date(),
  targetTimezoneOffset: number = 0, // minutes from UTC (e.g., -300 for EST)
): string {
  const slots = OPTIMAL_TIMES[platform];
  if (!slots) {
    // Fallback: return "fromTime + 1 hour"
    return new Date(fromTime.getTime() + 3600000).toISOString();
  }

  const targetDate = new Date(fromTime.getTime() + targetTimezoneOffset * 60000);
  const dayOfWeek = targetDate.getUTCDay();

  // Try current day first
  const todaySlots = slots[dayOfWeek] ?? [];
  const currentHour = targetDate.getUTCHours();
  const currentMin = targetDate.getUTCMinutes();
  const currentTotalMin = currentHour * 60 + currentMin;

  for (const slot of todaySlots) {
    const [h, m] = slot.split(':').map(Number);
    const slotTotalMin = h * 60 + m;
    if (slotTotalMin > currentTotalMin) {
      // Found a slot today
      const result = new Date(fromTime);
      result.setUTCHours(h, m, 0, 0);
      return result.toISOString();
    }
  }

  // No more slots today — check next day
  for (let dayOffset = 1; dayOffset <= 7; dayOffset++) {
    const nextDay = (dayOfWeek + dayOffset) % 7;
    const nextSlots = slots[nextDay] ?? [];
    if (nextSlots.length > 0) {
      const [h, m] = nextSlots[0].split(':').map(Number);
      const result = new Date(fromTime);
      result.setDate(result.getDate() + dayOffset);
      result.setUTCHours(h, m, 0, 0);
      return result.toISOString();
    }
  }

  // Fallback
  return new Date(fromTime.getTime() + 86400000).toISOString();
}

/**
 * Build a schedule plan for a list of post jobs.
 * Accounts for rate limits and spreads posts across available slots.
 */
export function buildSchedule(
  jobs: PostJob[],
  accountDailyLimits: Map<string, number>,
): ScheduleEntry[] {
  const entries: ScheduleEntry[] = [];
  const now = new Date();

  // Sort by priority (scheduled first, then by creation time)
  const sorted = [...jobs].sort((a, b) => {
    // Pre-scheduled jobs first
    if (a.scheduledAt && !b.scheduledAt) return -1;
    if (!a.scheduledAt && b.scheduledAt) return 1;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  // Track post counts per account per day
  const postsPerAccountPerDay = new Map<string, number>();

  for (const job of sorted) {
    const accountKey = job.accountId;
    const dailyLimit = accountDailyLimits.get(accountKey) ?? DEFAULT_RATE_LIMITS[job.platform].maxDaily;
    const currentCount = postsPerAccountPerDay.get(accountKey) ?? 0;

    if (currentCount >= dailyLimit) {
      // Skip this job for now (or we could advance to next day)
      continue;
    }

    let scheduledAt: string;
    if (job.scheduledAt) {
      scheduledAt = job.scheduledAt;
    } else {
      // Find next optimal slot
      scheduledAt = getNextOptimalSlot(job.platform, now);
    }

    entries.push({
      accountId: job.accountId,
      platform: job.platform,
      jobId: job.id,
      scheduledAt,
      priority: entries.length,
    });

    postsPerAccountPerDay.set(accountKey, currentCount + 1);
  }

  // Sort by scheduled time
  entries.sort((a, b) =>
    new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
  );

  return entries;
}

/**
 * Get the suggested number of posts per day for a platform to grow safely.
 * Conservative numbers that avoid triggering spam filters.
 */
export function getSuggestedDailyPostCount(platform: SocialPlatform): number {
  switch (platform) {
    case 'tiktok':
      return 2; // 1-3 is safe, more can trigger limits
    case 'youtube':
      return 1; // Quality over quantity for Shorts
    case 'instagram':
      return 1; // 1-2 Reels per day is optimal
    case 'facebook':
      return 2; // 1-3 per day for short video content
    default:
      return 1;
  }
}
