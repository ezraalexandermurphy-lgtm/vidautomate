/**
 * Social Media Automation Engine - Shared Types
 */

/** Supported social media platforms */
export type SocialPlatform = 'tiktok' | 'youtube' | 'instagram' | 'facebook';

/** Post status lifecycle */
export type PostStatus = 'pending' | 'uploading' | 'posted' | 'scheduled' | 'failed';

/** Credentials for a social media account */
export interface SocialAccountCredentials {
  /** OAuth access token */
  accessToken?: string;
  /** OAuth refresh token */
  refreshToken?: string;
  /** Token expiry timestamp (ms) */
  tokenExpiresAt?: number;
  /** Session cookies (for browser-automated platforms) */
  sessionCookies?: string;
  /** API key (for platforms that use keys) */
  apiKey?: string;
  /** Username/email for login */
  username?: string;
  /** Password (stored encrypted at rest) */
  encryptedPassword?: string;
}

/** A linked social media account */
export interface SocialAccount {
  /** Unique account ID */
  id: string;
  /** Platform type */
  platform: SocialPlatform;
  /** Display name on the platform */
  displayName: string;
  /** Account handle/username */
  handle: string;
  /** Whether this account is active */
  active: boolean;
  /** Daily post limit for this account */
  dailyPostLimit: number;
  /** Posts made today (counter, resets daily) */
  postsToday: number;
  /** Last post timestamp */
  lastPostedAt?: string;
  /** Account-specific rate limit config */
  rateLimit?: RateLimitConfig;
  /** Encrypted credentials */
  credentials: SocialAccountCredentials;
  /** Creation timestamp */
  createdAt: string;
}

/** A video to be posted */
export interface PostJob {
  /** Unique post job ID */
  id: string;
  /** Target platform */
  platform: SocialPlatform;
  /** Account ID to post from */
  accountId: string;
  /** Absolute path to the video file */
  videoPath: string;
  /** Post caption/description */
  caption: string;
  /** Hashtags (without #) */
  hashtags: string[];
  /** @mentions */
  mentions?: string[];
  /** Scheduled post time (ISO string). If omitted, post ASAP. */
  scheduledAt?: string;
  /** Whether this was queued for scheduling vs immediate post */
  isScheduled: boolean;
  /** Current status */
  status: PostStatus;
  /** Creation timestamp */
  createdAt: string;
  /** Any error message on failure */
  errorMessage?: string;
  /** Affiliate link to embed (if applicable) */
  affiliateLink?: string;
}

/** Result of posting a video */
export interface PostResult {
  /** Post job ID */
  jobId: string;
  /** Post ID on the platform */
  platformPostId: string;
  /** URL to the post on the platform */
  postUrl: string;
  /** Whether post was successful */
  success: boolean;
  /** Error message if failed */
  errorMessage?: string;
  /** Timestamp when posted */
  postedAt: string;
}

/** Engagement metrics for a post */
export interface EngagementMetrics {
  /** Platform post ID */
  platformPostId: string;
  /** View count */
  views: number;
  /** Like count */
  likes: number;
  /** Comment count */
  comments: number;
  /** Share count */
  shares: number;
  /** Save/bookmark count */
  saves?: number;
  /** Subscriber/follower change attributable to this post */
  followerDelta?: number;
  /** When metrics were fetched */
  fetchedAt: string;
}

/** Rate limit configuration for a platform */
export interface RateLimitConfig {
  /** Max posts per day */
  maxDaily: number;
  /** Min seconds between posts */
  minIntervalSeconds: number;
  /** Max posts per hour */
  maxHourly: number;
  /** Cooldown after N consecutive posts (seconds) */
  cooldownAfterCount: number;
  /** Cooldown duration (seconds) */
  cooldownDurationSeconds: number;
}

/** Optimal posting times per platform */
export interface PlatformOptimalTimes {
  /** Days of week (0=Sunday, 6=Saturday) */
  [dayOfWeek: number]: string[]; // Array of hour strings like "09:00", "14:00"
}

/** Schedule entry for planning */
export interface ScheduleEntry {
  /** Account ID */
  accountId: string;
  /** Platform */
  platform: SocialPlatform;
  /** Post job ID */
  jobId: string;
  /** Scheduled time */
  scheduledAt: string;
  /** Priority (lower = higher priority) */
  priority: number;
}

/** Account health status */
export interface AccountHealth {
  /** Account ID */
  accountId: string;
  /** Is account in good standing */
  healthy: boolean;
  /** Last check timestamp */
  lastCheckedAt: string;
  /** Warning flags */
  warnings: string[];
  /** Account action status (normal, restricted, banned) */
  status: 'normal' | 'restricted' | 'banned';
  /** Rate limit remaining */
  rateLimitRemaining: number;
  /** When rate limit resets */
  rateLimitResetsAt?: string;
}

/** Default rate limits per platform (conservative) */
export const DEFAULT_RATE_LIMITS: Record<SocialPlatform, RateLimitConfig> = {
  tiktok: {
    maxDaily: 5,
    minIntervalSeconds: 3600, // 1 hour
    maxHourly: 1,
    cooldownAfterCount: 3,
    cooldownDurationSeconds: 86400, // 24h
  },
  youtube: {
    maxDaily: 10,
    minIntervalSeconds: 1800, // 30 min
    maxHourly: 2,
    cooldownAfterCount: 5,
    cooldownDurationSeconds: 43200, // 12h
  },
  instagram: {
    maxDaily: 4,
    minIntervalSeconds: 7200, // 2 hours
    maxHourly: 1,
    cooldownAfterCount: 3,
    cooldownDurationSeconds: 86400, // 24h
  },
  facebook: {
    maxDaily: 8,
    minIntervalSeconds: 1800, // 30 min
    maxHourly: 2,
    cooldownAfterCount: 5,
    cooldownDurationSeconds: 43200, // 12h
  },
};
