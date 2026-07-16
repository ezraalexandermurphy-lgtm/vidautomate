// ──────────────────────────────────────────────
// Dashboard API Routes
// ──────────────────────────────────────────────

import { Hono } from 'hono';
import { getDb, query } from '@vidautomate/core';

export const dashboardRoutes = new Hono();

// GET /api/dashboard/metrics — aggregate KPIs
dashboardRoutes.get('/metrics', async (c) => {
  try {
    const db = getDb();

    // 24h video count
    const recentVideos = await query<{ count: number }>(
      `SELECT COUNT(*) as count FROM posts
       WHERE status = 'posted' AND posted_at >= datetime('now', '-1 day')`,
    );

    // 7d video count
    const weekVideos = await query<{ count: number }>(
      `SELECT COUNT(*) as count FROM posts
       WHERE status = 'posted' AND posted_at >= datetime('now', '-7 days')`,
    );

    // 30d views
    const views30d = await query<{ total: number }>(
      `SELECT COALESCE(SUM(views), 0) as total FROM post_analytics
       WHERE recorded_at >= datetime('now', '-30 days')`,
    );

    // 30d revenue
    const revenue30d = await query<{ total: number }>(
      `SELECT COALESCE(SUM(revenue_est_usd), 0) as total FROM post_analytics
       WHERE recorded_at >= datetime('now', '-30 days')`,
    );

    // Active accounts
    const activeAccounts = await query<{ count: number }>(
      `SELECT COUNT(*) as count FROM social_accounts WHERE status = 'active'`,
    );

    // Accounts by platform
    const accountsByPlatform = await query<{ platform: string; count: number }>(
      `SELECT platform, COUNT(*) as count FROM social_accounts WHERE status = 'active' GROUP BY platform`,
    );

    const platformMap: Record<string, number> = {};
    for (const row of accountsByPlatform) {
      platformMap[row.platform] = row.count;
    }

    // Cost per video (average)
    const costData = await query<{ avg: number }>(
      `SELECT COALESCE(AVG(cost_usd), 0) as avg FROM videos WHERE status = 'ready'`,
    );

    const totalViews30d = (views30d[0]?.total ?? 0);
    const totalRevenue30d = (revenue30d[0]?.total ?? 0);
    const rpm = totalViews30d > 0 ? (totalRevenue30d / totalViews30d) * 1000 : 0;

    return c.json({
      total_videos_published_24h: recentVideos[0]?.count ?? 0,
      total_videos_published_7d: weekVideos[0]?.count ?? 0,
      total_views_30d: totalViews30d,
      total_revenue_30d: totalRevenue30d,
      rpm_30d: rpm,
      active_accounts: activeAccounts[0]?.count ?? 0,
      accounts_by_platform: platformMap,
      cost_per_video: costData[0]?.avg ?? 0,
      system_status: 'healthy',
    });
  } catch (err) {
    console.error('[dashboard] Error fetching metrics:', err);
    return c.json({
      total_videos_published_24h: 0,
      total_videos_published_7d: 0,
      total_views_30d: 0,
      total_revenue_30d: 0,
      rpm_30d: 0,
      active_accounts: 0,
      accounts_by_platform: {},
      cost_per_video: 0,
      system_status: 'error',
    }, 200); // still return 200, but show degraded status
  }
});

// GET /api/dashboard/recent-posts — latest 20 posts with analytics
dashboardRoutes.get('/recent-posts', async (c) => {
  try {
    const posts = await query<{
      id: string;
      platform: string;
      username: string;
      status: string;
      scheduled_at: string | null;
      posted_at: string | null;
      views: number;
      revenue: number;
    }>(
      `SELECT p.id, p.platform, sa.username, p.status, p.scheduled_at, p.posted_at,
              COALESCE(pa.views, 0) as views, COALESCE(pa.revenue_est_usd, 0) as revenue
       FROM posts p
       LEFT JOIN social_accounts sa ON p.account_id = sa.id
       LEFT JOIN post_analytics pa ON pa.post_id = p.id
       ORDER BY COALESCE(p.posted_at, p.created_at) DESC
       LIMIT 20`,
    );
    return c.json(posts);
  } catch (err) {
    console.error('[dashboard] Error fetching posts:', err);
    return c.json([]);
  }
});