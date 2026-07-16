#!/usr/bin/env bash
# ──────────────────────────────────────────────
# VidAutomate — Publish script for web-app
# Kills whatever is on port 3000, then starts
# the web-app server.
# ──────────────────────────────────────────────
set -euo pipefail

echo "[publish] Killing existing process on port 3000..."
sudo sh -c 'lsof -t -iTCP:3000 -sTCP:LISTEN 2>/dev/null | xargs -r kill -9 2>/dev/null' || true
sleep 1

echo "[publish] Starting VidAutomate web-app..."
cd "$(dirname "$0")/packages/web-app"

# Run the server in background
nohup bun run src/server.ts > /tmp/vidautomate-web.log 2>&1 &

echo "[publish] Server started on port 3000 (PID: $!)"
echo "[publish] Logs: /tmp/vidautomate-web.log"