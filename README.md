# VidAutomate

Autonomous short-form AI video generation, social media management, and monetization.

## Architecture

```
vidautomate/
├── packages/
│   ├── core/             # Shared types, database client, schema migrations
│   ├── video-pipeline/   # AI video generation (scripts, TTS, visuals, assembly)
│   ├── social-engine/    # Social media account mgmt, upload, scheduling
│   └── web-app/          # Dashboard UI + API server (port 3000)
```

## Getting Started

```bash
bun install
bun run db:migrate
bun run dev
```

## Database

Uses Turso (SQLite-compatible distributed DB). Schema migrations in `packages/core/src/db/`.

## Deployment

The web app serves on port 3000. Run `bun run publish` from the monorepo root to rebuild and publish.