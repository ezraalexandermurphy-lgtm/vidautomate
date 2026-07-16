// ──────────────────────────────────────────────
// VidAutomate — Shared Type Definitions
// ──────────────────────────────────────────────

/** Supported social media platforms */
export type Platform = 'tiktok' | 'youtube_shorts' | 'instagram_reels' | 'facebook';

/** Post status lifecycle */
export type PostStatus = 'draft' | 'scheduled' | 'posting' | 'posted' | 'failed';

/** Account health status */
export type AccountStatus = 'active' | 'rate_limited' | 'suspended' | 'expired';

/** Video generation status */
export type VideoStatus = 'pending' | 'scripting' | 'rendering' | 'ready' | 'failed';

// ─── Social Account ───────────────────────────

export interface SocialAccount {
  id: string;
  platform: Platform;
  username: string;
  /** Encrypted credentials / session tokens */
  credentials: string;
  status: AccountStatus;
  /** Daily post count for rate-limit tracking */
  posts_today: number;
  /** Last rate-limit reset timestamp */
  rate_limit_reset_at: string | null;
  created_at: string;
  updated_at: string;
}

// ─── Content Script ───────────────────────────

export interface ContentScript {
  id: string;
  video_id: string;
  /** The raw script text (may include scene markers) */
  script_text: string;
  /** LLM model used (e.g. 'openai/gpt-4o', 'claude-3') */
  model: string;
  /** Tone / style prompt used */
  style: string;
  /** Word count for TTS duration estimation */
  word_count: number;
  created_at: string;
}

// ─── Video ────────────────────────────────────

export interface Video {
  id: string;
  script_id: string;
  /** File path to rendered video */
  file_path: string | null;
  /** Duration in seconds */
  duration_seconds: number | null;
  /** Voice model used (e.g. 'elevenlabs/tarzan') */
  voice_model: string | null;
  /** Status in generation pipeline */
  status: VideoStatus;
  /** Error message if failed */
  error_message: string | null;
  /** Generation cost in USD (for tracking RPM efficiency) */
  cost_usd: number;
  created_at: string;
  updated_at: string;
}

// ─── Post ─────────────────────────────────────

export interface Post {
  id: string;
  video_id: string;
  account_id: string;
  platform: Platform;
  status: PostStatus;
  /** Scheduled posting time (UTC) */
  scheduled_at: string | null;
  /** Actual posted time (UTC) */
  posted_at: string | null;
  /** Platform's post ID after publishing */
  platform_post_id: string | null;
  /** Platform's post URL */
  platform_post_url: string | null;
  /** Error message if posting failed */
  error_message: string | null;
  /** Affiliate link embedded in this post (if any) */
  affiliate_link: string | null;
  created_at: string;
  updated_at: string;
}

// ─── Post Analytics ───────────────────────────

export interface PostAnalytics {
  id: string;
  post_id: string;
  /** Snapshot timestamp */
  recorded_at: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  /** Estimated revenue from this post (USD) */
  revenue_est_usd: number;
  /** Source of revenue data: 'platform_api' | 'estimated' */
  revenue_source: string;
}

// ─── Account Analytics (daily rollup) ─────────

export interface AccountAnalytics {
  id: string;
  account_id: string;
  date: string; // YYYY-MM-DD
  followers: number;
  total_views: number;
  total_revenue_usd: number;
  posts_published: number;
}

// ─── Schedule ─────────────────────────────────

export interface Schedule {
  id: string;
  account_id: string;
  platform: Platform;
  /** Cron expression or 'N per day' config */
  posts_per_day: number;
  /** Preferred posting times (UTC hours array) */
  post_times: string; // JSON array like '["08:00","14:00","20:00"]'
  /** Whether this schedule is active */
  active: boolean;
  created_at: string;
  updated_at: string;
}

// ─── Config ───────────────────────────────────

export interface SystemConfig {
  key: string;
  value: string; // JSON-encoded
  description: string | null;
  updated_at: string;
}

// ─── API Types ────────────────────────────────

export interface DashboardMetrics {
  total_videos_published_24h: number;
  total_videos_published_7d: number;
  total_views_30d: number;
  total_revenue_30d: number;
  rpm_30d: number;
  active_accounts: number;
  accounts_by_platform: Record<Platform, number>;
  recent_posts: (Post & { video_file_path?: string; platform_username?: string })[];
  system_status: 'healthy' | 'degraded' | 'error';
}