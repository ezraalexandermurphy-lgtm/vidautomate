// ──────────────────────────────────────────────
// VidAutomate — Web App Server
// Main entry point for the dashboard & API server.
// Serves on port 3000 (all interfaces).
// ──────────────────────────────────────────────

import { serve } from 'bun';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serveStatic } from 'hono/bun';
import { dashboardRoutes } from './routes/dashboard.js';
import { videosRoutes } from './routes/videos.js';
import { accountsRoutes } from './routes/accounts.js';
import { analyticsRoutes } from './routes/analytics.js';
import { schedulerRoutes } from './routes/scheduler.js';
import { workflowRoutes } from './routes/workflow.js';

const app = new Hono();

// ─── Middleware ───────────────────────────────

app.use('*', cors());

// ─── API Routes ──────────────────────────────

app.route('/api/dashboard', dashboardRoutes);
app.route('/api/videos', videosRoutes);
app.route('/api/accounts', accountsRoutes);
app.route('/api/analytics', analyticsRoutes);
app.route('/api/scheduler', schedulerRoutes);
app.route('/api/workflow', workflowRoutes);

// ─── Health Check ────────────────────────────

app.get('/api/health', (c) => c.json({
  status: 'healthy',
  version: '0.1.0',
  uptime: process.uptime(),
  timestamp: new Date().toISOString(),
}));

// ─── Static Dashboard Frontend ──────────────

// Serve index.html for the dashboard SPA
app.get('/', async (c) => {
  const html = await getDashboardHtml();
  return c.html(html);
});

// Serve static assets (CSS, JS)
app.use('/static/*', serveStatic({ root: './src/frontend' }));

// ─── Start Server ────────────────────────────

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0'; // bind all interfaces

console.log(`[web-app] Starting VidAutomate dashboard on http://${HOST}:${PORT}`);

serve({
  fetch: app.fetch,
  port: PORT,
  hostname: HOST,
});

// ─── Dashboard HTML (inline) ─────────────────

async function getDashboardHtml(): Promise<string> {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>VidAutomate Dashboard</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    @keyframes pulse-slow {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.7; }
    }
    .status-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; margin-right: 6px; }
    .status-dot.healthy { background: #22c55e; }
    .status-dot.degraded { background: #eab308; animation: pulse-slow 2s infinite; }
    .status-dot.error { background: #ef4444; animation: pulse-slow 1s infinite; }
    .stat-card { background: #1e293b; border-radius: 12px; padding: 1.25rem; }
    .stat-value { font-size: 1.875rem; font-weight: 700; color: #f8fafc; }
    .stat-label { font-size: 0.875rem; color: #94a3b8; margin-top: 0.25rem; }
    .refresh-btn { background: #3b82f6; color: white; border: none; padding: 0.5rem 1rem; border-radius: 8px; cursor: pointer; font-size: 0.875rem; }
    .refresh-btn:hover { background: #2563eb; }
    body { background: #0f172a; color: #e2e8f0; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 0.75rem 1rem; border-bottom: 1px solid #334155; }
    th { color: #94a3b8; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
    .badge { font-size: 0.75rem; padding: 0.125rem 0.5rem; border-radius: 999px; }
    .badge-posted { background: #166534; color: #bbf7d0; }
    .badge-failed { background: #7f1d1d; color: #fecaca; }
    .badge-scheduled { background: #1e3a5f; color: #bfdbfe; }
    .badge-draft { background: #334155; color: #cbd5e1; }
  </style>
</head>
<body class="min-h-screen">
  <div class="max-w-6xl mx-auto px-4 py-6">
    <!-- Header -->
    <div class="flex items-center justify-between mb-8">
      <div>
        <h1 class="text-2xl font-bold text-white">VidAutomate</h1>
        <p class="text-sm text-slate-400 mt-1">Autonomous Content Factory</p>
      </div>
      <div class="flex items-center gap-4">
        <span id="systemStatus" class="flex items-center text-sm">
          <span class="status-dot healthy" id="statusDot"></span>
          <span id="statusText">Healthy</span>
        </span>
        <button class="refresh-btn" onclick="refreshDashboard()">↻ Refresh</button>
      </div>
    </div>

    <!-- Stats Grid -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8" id="statsGrid">
      <div class="stat-card">
        <div class="stat-value" id="statVideos24h">—</div>
        <div class="stat-label">Published (24h)</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" id="statViews30d">—</div>
        <div class="stat-label">Views (30d)</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" id="statRevenue30d">—</div>
        <div class="stat-label">Revenue (30d)</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" id="statAccounts">—</div>
        <div class="stat-label">Active Accounts</div>
      </div>
    </div>

    <!-- Secondary Metrics -->
    <div class="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8" id="metricsGrid">
      <div class="stat-card">
        <div class="stat-value" id="statRpm">—</div>
        <div class="stat-label">RPM ($ per 1K views)</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" id="statVideos7d">—</div>
        <div class="stat-label">Published (7d)</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" id="statCostPerVideo">—</div>
        <div class="stat-label">Cost Per Video</div>
      </div>
    </div>

    <!-- Recent Posts Table -->
    <div class="bg-slate-800 rounded-xl p-6 mb-8">
      <h2 class="text-lg font-semibold text-white mb-4">Recent Posts</h2>
      <div class="overflow-x-auto">
        <table id="postsTable">
          <thead>
            <tr>
              <th>Platform</th>
              <th>Account</th>
              <th>Status</th>
              <th>Scheduled</th>
              <th>Views</th>
              <th>Revenue</th>
            </tr>
          </thead>
          <tbody id="postsBody">
            <tr><td colspan="6" class="text-center text-slate-500 py-8">Loading...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Account Health -->
    <div class="bg-slate-800 rounded-xl p-6">
      <h2 class="text-lg font-semibold text-white mb-4">Account Health</h2>
      <div class="overflow-x-auto">
        <table id="accountsTable">
          <thead>
            <tr>
              <th>Platform</th>
              <th>Username</th>
              <th>Status</th>
              <th>Posts Today</th>
              <th>Followers</th>
              <th>Revenue</th>
            </tr>
          </thead>
          <tbody id="accountsBody">
            <tr><td colspan="6" class="text-center text-slate-500 py-8">Loading...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <script>
    async function refreshDashboard() {
      try {
        const [metricsRes, postsRes, accountsRes] = await Promise.all([
          fetch('/api/dashboard/metrics'),
          fetch('/api/dashboard/recent-posts'),
          fetch('/api/accounts'),
        ]);

        const metrics = await metricsRes.json();
        const posts = await postsRes.json();
        const accounts = await accountsRes.json();

        // Stats
        document.getElementById('statVideos24h').textContent = metrics.total_videos_published_24h ?? 0;
        document.getElementById('statViews30d').textContent = (metrics.total_views_30d ?? 0).toLocaleString();
        document.getElementById('statRevenue30d').textContent = '$' + (metrics.total_revenue_30d ?? 0).toFixed(2);
        document.getElementById('statAccounts').textContent = metrics.active_accounts ?? 0;
        document.getElementById('statRpm').textContent = '$' + (metrics.rpm_30d ?? 0).toFixed(4);
        document.getElementById('statVideos7d').textContent = metrics.total_videos_published_7d ?? 0;
        document.getElementById('statCostPerVideo').textContent = '$' + (metrics.cost_per_video ?? 0).toFixed(3);

        // System status
        const statusDot = document.getElementById('statusDot');
        const statusText = document.getElementById('statusText');
        const status = metrics.system_status || 'healthy';
        statusDot.className = 'status-dot ' + status;
        statusText.textContent = status.charAt(0).toUpperCase() + status.slice(1);

        // Posts table
        const postsBody = document.getElementById('postsBody');
        if (posts.length === 0) {
          postsBody.innerHTML = '<tr><td colspan="6" class="text-center text-slate-500 py-8">No posts yet</td></tr>';
        } else {
          postsBody.innerHTML = posts.map(p => {
            const statusClass = 'badge-' + p.status;
            const views = p.views ?? 0;
            const revenue = p.revenue ?? 0;
            const scheduled = p.scheduled_at ? new Date(p.scheduled_at).toLocaleDateString() : '—';
            return \`<tr>
              <td>\${p.platform || '—'}</td>
              <td>\${p.username || '—'}</td>
              <td><span class="badge \${statusClass}">\${p.status}</span></td>
              <td>\${scheduled}</td>
              <td>\${views.toLocaleString()}</td>
              <td>$\${revenue.toFixed(2)}</td>
            </tr>\`;
          }).join('');
        }

        // Accounts table
        const accountsBody = document.getElementById('accountsBody');
        if (accounts.length === 0) {
          accountsBody.innerHTML = '<tr><td colspan="6" class="text-center text-slate-500 py-8">No accounts configured</td></tr>';
        } else {
          accountsBody.innerHTML = accounts.map(a => {
            const statusClass = a.status === 'active' ? 'badge-posted' : a.status === 'rate_limited' ? 'badge-scheduled' : 'badge-failed';
            return \`<tr>
              <td>\${a.platform || '—'}</td>
              <td>\${a.username || '—'}</td>
              <td><span class="badge \${statusClass}">\${a.status}</span></td>
              <td>\${a.posts_today ?? 0}</td>
              <td>\${(a.followers ?? 0).toLocaleString()}</td>
              <td>$\${(a.total_revenue ?? 0).toFixed(2)}</td>
            </tr>\`;
          }).join('');
        }
      } catch (err) {
        console.error('Failed to refresh dashboard:', err);
        document.getElementById('postsBody').innerHTML = '<tr><td colspan="6" class="text-center text-red-400 py-8">Failed to load data</td></tr>';
      }
    }

    // Auto-refresh every 30 seconds
    refreshDashboard();
    setInterval(refreshDashboard, 30000);
  </script>
</body>
</html>`;
}