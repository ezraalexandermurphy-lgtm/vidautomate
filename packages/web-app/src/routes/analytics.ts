// ──────────────────────────────────────────────
// Analytics API Routes
// ──────────────────────────────────────────────

import { Hono } from 'hono';
import { getDb, query } from '@vidautomate/core';

export const analyticsRoutes = new Hono();

// GET /api/analytics/overview — high-level analytics
analyticsRoutes.get('/overview', async (c) => {
  try {
    // Revenue by platform (last 30 days)
    const revenueByPlatform = await query<{ platform: string; revenue: number }>(
      `SELECT p.platform, COALESCE(SUM(pa.revenue_est_usd), 0) as revenue
       FROM post_analytics pa
       JOIN posts p ON pa.post_id = p.id
       WHERE pa.recorded_at >= datetime('now', '-30 days')
       GROUP BY p.platform`,
    );

    // Views by platform (last 30 days)
    const viewsByPlatform = await query<{ platform: string; views: number }>(
      `SELECT p.platform, COALESCE(SUM(pa.views), 0) as views
       FROM post_analytics pa
       JOIN posts p ON pa.post_id = p.id
       WHERE pa.recorded_at >= datetime('now', '-30 days')
       GROUP BY p.platform`,
    );

    // Daily revenue (last 14 days)
    const dailyRevenue = await query<{ date: string; revenue: number }>(
      `SELECT date(recorded_at) as date, COALESCE(SUM(revenue_est_usd), 0) as revenue
       FROM post_analytics
       WHERE recorded_at >= datetime('now', '-14 days')
       GROUP BY date(recorded_at)
       ORDER BY date ASC`,
    );

    // Daily views (last 14 days)
    const dailyViews = await query<{ date: string; views: number }>(
      `SELECT date(recorded_at) as date, COALESCE(SUM(views), 0) as views
       FROM post_analytics
       WHERE recorded_at >= datetime('now', '-14 days')
       GROUP BY date(recorded_at)
       ORDER BY date ASC`,
    );

    // Total revenue all time
    const totalRevenue = await query<{ total: number }>(
      `SELECT COALESCE(SUM(revenue_est_usd), 0) as total FROM post_analytics`,
    );

    // Total views all time
    const totalViews = await query<{ total: number }>(
      `SELECT COALESCE(SUM(views), 0) as total FROM post_analytics`,
    );

    return c.json({
      revenue_by_platform: revenueByPlatform,
      views_by_platform: viewsByPlatform,
      daily_revenue: dailyRevenue,
      daily_views: dailyViews,
      total_revenue: totalRevenue[0]?.total ?? 0,
      total_views: totalViews[0]?.total ?? 0,
    });
  } catch (err) {
    console.error('[analytics] Error getting overview:', err);
    return c.json({ error: 'Failed to get analytics overview' }, 500);
  }
});

// GET /api/analytics/account/:id — analytics for a specific account
analyticsRoutes.get('/account/:id', async (c) => {
  const { id } = c.req.param();
  try {
    const dailyStats = await query(
      `SELECT * FROM account_analytics
       WHERE account_id = ?
       ORDER BY date DESC
       LIMIT 30`,
      { id },
    );

    const postStats = await query(
      `SELECT p.id, p.platform, p.status, p.posted_at, pa.views, pa.revenue_est_usd
       FROM posts p
       LEFT JOIN post_analytics pa ON pa.post_id = p.id
       WHERE p.account_id = ?
       ORDER BY COALESCE(p.posted_at, p.created_at) DESC
       LIMIT 20`,
      { id },
    );

    return c.json({ daily_stats: dailyStats, recent_posts: postStats });
  } catch (err) {
    console.error('[analytics] Error getting account analytics:', err);
    return c.json({ error: 'Failed to get account analytics' }, 500);
  }
});