// ──────────────────────────────────────────────
// VidAutomate — Database Schema (SQL)
// All tables use TEXT for UUIDs and timestamps
// for maximum SQLite/Turso compatibility.
// ──────────────────────────────────────────────

export const SCHEMA_VERSION = 1;

export const CREATE_TABLES_SQL = `
-- Videos table: tracks generated video files
CREATE TABLE IF NOT EXISTS videos (
  id            TEXT PRIMARY KEY,
  script_id     TEXT NOT NULL,
  file_path     TEXT,
  duration_seconds  REAL,
  voice_model   TEXT,
  status        TEXT NOT NULL DEFAULT 'pending'
                CHECK(status IN ('pending','scripting','rendering','ready','failed')),
  error_message TEXT,
  cost_usd      REAL NOT NULL DEFAULT 0.0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Content scripts: AI-generated scripts for videos
CREATE TABLE IF NOT EXISTS content_scripts (
  id            TEXT PRIMARY KEY,
  video_id      TEXT NOT NULL,
  script_text   TEXT NOT NULL,
  model         TEXT NOT NULL,
  style         TEXT NOT NULL DEFAULT 'informative',
  word_count    INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (video_id) REFERENCES videos(id)
);

-- Social accounts: platform accounts managed by the system
CREATE TABLE IF NOT EXISTS social_accounts (
  id                TEXT PRIMARY KEY,
  platform          TEXT NOT NULL
                    CHECK(platform IN ('tiktok','youtube_shorts','instagram_reels','facebook')),
  username          TEXT NOT NULL,
  credentials       TEXT NOT NULL,  -- encrypted session/oauth data
  status            TEXT NOT NULL DEFAULT 'active'
                    CHECK(status IN ('active','rate_limited','suspended','expired')),
  posts_today       INTEGER NOT NULL DEFAULT 0,
  rate_limit_reset_at TEXT,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Posts: scheduled and published content
CREATE TABLE IF NOT EXISTS posts (
  id                TEXT PRIMARY KEY,
  video_id          TEXT NOT NULL,
  account_id        TEXT NOT NULL,
  platform          TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'draft'
                    CHECK(status IN ('draft','scheduled','posting','posted','failed')),
  scheduled_at      TEXT,
  posted_at         TEXT,
  platform_post_id  TEXT,
  platform_post_url TEXT,
  error_message     TEXT,
  affiliate_link    TEXT,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (video_id) REFERENCES videos(id),
  FOREIGN KEY (account_id) REFERENCES social_accounts(id)
);

-- Post analytics: per-post performance snapshots
CREATE TABLE IF NOT EXISTS post_analytics (
  id                TEXT PRIMARY KEY,
  post_id           TEXT NOT NULL,
  recorded_at       TEXT NOT NULL DEFAULT (datetime('now')),
  views             INTEGER NOT NULL DEFAULT 0,
  likes             INTEGER NOT NULL DEFAULT 0,
  comments          INTEGER NOT NULL DEFAULT 0,
  shares            INTEGER NOT NULL DEFAULT 0,
  revenue_est_usd   REAL NOT NULL DEFAULT 0.0,
  revenue_source    TEXT NOT NULL DEFAULT 'estimated'
                    CHECK(revenue_source IN ('platform_api','estimated')),
  FOREIGN KEY (post_id) REFERENCES posts(id)
);

-- Account analytics: daily rollup per account
CREATE TABLE IF NOT EXISTS account_analytics (
  id                TEXT PRIMARY KEY,
  account_id        TEXT NOT NULL,
  date              TEXT NOT NULL,  -- YYYY-MM-DD
  followers         INTEGER NOT NULL DEFAULT 0,
  total_views       INTEGER NOT NULL DEFAULT 0,
  total_revenue_usd REAL NOT NULL DEFAULT 0.0,
  posts_published   INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (account_id) REFERENCES social_accounts(id)
);

-- Schedules: posting schedules per account
CREATE TABLE IF NOT EXISTS schedules (
  id                TEXT PRIMARY KEY,
  account_id        TEXT NOT NULL,
  platform          TEXT NOT NULL,
  posts_per_day     INTEGER NOT NULL DEFAULT 3,
  post_times        TEXT NOT NULL DEFAULT '["08:00","14:00","20:00"]',
  active            INTEGER NOT NULL DEFAULT 1,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (account_id) REFERENCES social_accounts(id)
);

-- System configuration
CREATE TABLE IF NOT EXISTS system_config (
  key               TEXT PRIMARY KEY,
  value             TEXT NOT NULL,
  description       TEXT,
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_videos_status ON videos(status);
CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status);
CREATE INDEX IF NOT EXISTS idx_posts_account ON posts(account_id);
CREATE INDEX IF NOT EXISTS idx_posts_scheduled ON posts(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_post_analytics_post ON post_analytics(post_id);
CREATE INDEX IF NOT EXISTS idx_post_analytics_recorded ON post_analytics(recorded_at);
CREATE INDEX IF NOT EXISTS idx_account_analytics_date ON account_analytics(date);
CREATE INDEX IF NOT EXISTS idx_account_analytics_account ON account_analytics(account_id);
CREATE INDEX IF NOT EXISTS idx_schedules_active ON schedules(active);
`;

/** Default config values inserted on first migration */
export const DEFAULT_CONFIG: Record<string, string> = {
  system_name: JSON.stringify('VidAutomate'),
  version: JSON.stringify('0.1.0'),
  default_posts_per_day: JSON.stringify(3),
  default_post_times: JSON.stringify(['08:00', '14:00', '20:00']),
  rpm_target: JSON.stringify(0.01), // $0.01 per 1,000 views target
  cost_per_video_budget: JSON.stringify(0.05), // $0.05 per video generation budget
  affiliate_enabled: JSON.stringify(true),
  affiliate_commission_rate: JSON.stringify(0.05), // 5%
};