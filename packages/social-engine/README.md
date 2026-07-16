# @vidautomate/social-engine

Social media automation engine for VidAutomate. Handles account management, video upload/posting, scheduling, rate limiting, and engagement tracking across multiple platforms.

## Platforms Supported

- **TikTok** — Browser automation (Playwright) with API fallback for approved developer accounts
- **YouTube Shorts** — YouTube Data API v3 (via googleapis)
- **Instagram Reels** — Meta Graph API (v22.0)
- **Facebook Videos** — Meta Graph API (v22.0)

## Architecture

```
src/
├── index.ts                  # Main SocialEngine class (unified API)
├── types.ts                  # Shared types and defaults
├── rate-limiter.ts           # Per-account rate limiting
├── scheduler.ts              # Optimal posting time scheduling
├── tracker.ts                # Post status & engagement tracking
├── auth/
│   ├── index.ts
│   └── auth-manager.ts       # OAuth flows, token refresh, session mgmt
└── platforms/
    ├── index.ts              # Platform connector registry
    ├── base.ts               # PlatformConnector interface
    ├── tiktok.ts             # TikTok uploader
    ├── youtube.ts            # YouTube Shorts uploader
    ├── instagram.ts          # Instagram Reels uploader
    └── facebook.ts           # Facebook video uploader
```

## Usage

```typescript
import { SocialEngine } from '@vidautomate/social-engine';

const engine = new SocialEngine();

// Register an account
engine.registerAccount({
  id: 'yt-channel-1',
  platform: 'youtube',
  displayName: 'My Channel',
  handle: '@mychannel',
  active: true,
  dailyPostLimit: 5,
  postsToday: 0,
  credentials: {
    accessToken: 'ya29...',
    refreshToken: '1//...',
  },
  createdAt: new Date().toISOString(),
});

// Post a video immediately
const result = await engine.postNow(
  'yt-channel-1',
  '/path/to/video.mp4',
  'Check out this cool video!',
  ['shorts', 'viral', 'fyp'],
);

// Schedule a video
engine.scheduleVideo(
  'yt-channel-1',
  '/path/to/video.mp4',
  'Scheduled post!',
  '2025-01-15T14:00:00Z',
  ['scheduled', 'content'],
);
```

## Rate Limiting

Conservative defaults protect accounts from being flagged:

| Platform   | Posts/Day | Min Interval |
|------------|-----------|--------------|
| TikTok     | 5         | 1 hour       |
| YouTube    | 10        | 30 min       |
| Instagram  | 4         | 2 hours      |
| Facebook   | 8         | 30 min       |

## Authentication

Each platform uses its own auth flow:

- **YouTube**: OAuth 2.0 via Google APIs (googleapis library handles token refresh)
- **Instagram/Facebook**: Meta Graph API long-lived tokens (60 days)
- **TikTok**: OAuth 2.0 with 24h access tokens + 365d refresh tokens, or browser session cookies

Browser-automated platforms (TikTok fallback) use Playwright with session cookie restoration.
