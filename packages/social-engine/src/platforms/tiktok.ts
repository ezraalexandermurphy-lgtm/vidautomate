/**
 * TikTok Platform Connector
 *
 * TikTok's official API (v2) supports video upload via the
 * https://open.tiktokapis.com/v2/video/upload/ endpoint for
 * approved business accounts with the `video.upload` scope.
 *
 * However, for most accounts, browser automation is needed.
 * This module provides both approaches:
 *   1. API-based upload (for approved developer accounts)
 *   2. Browser automation fallback (Playwright-based)
 */

import type { PlatformConnector, UploadOptions, UploadResult } from './base.ts';
import type { PostStatus, EngagementMetrics } from '../types.ts';

/**
 * Upload video file to TikTok via the official API.
 */
async function uploadViaApi(
  videoPath: string,
  caption: string,
  accessToken: string,
): Promise<UploadResult> {
  try {
    // Step 1: Initialize upload
    const videoFile = await readFileAsBlob(videoPath);

    const initResponse = await fetch(
      'https://open.tiktokapis.com/v2/video/upload/',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          source_info: {
            source: 'FILE_UPLOAD',
            video_size: videoFile.size,
            chunk_size: videoFile.size,
            total_chunk_count: 1,
          },
        }),
      },
    );

    if (!initResponse.ok) {
      const errorBody = await initResponse.text();
      return {
        success: false,
        errorMessage: `TikTok API init failed (${initResponse.status}): ${errorBody}`,
      };
    }

    const initData = await initResponse.json();
    const uploadUrl = initData?.data?.upload_url;
    if (!uploadUrl) {
      return {
        success: false,
        errorMessage: 'TikTok did not return an upload URL',
      };
    }

    // Step 2: Upload video file
    const uploadResponse = await fetch(uploadUrl, {
      method: 'PUT',
      body: videoFile,
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Range': `bytes 0-${videoFile.size - 1}/${videoFile.size}`,
      },
    });

    if (!uploadResponse.ok) {
      return {
        success: false,
        errorMessage: `TikTok video upload failed: ${uploadResponse.status}`,
      };
    }

    const publishId = uploadResponse.headers.get('x-upload-id') || '';

    // Step 3: Publish the video
    const publishResponse = await fetch(
      'https://open.tiktokapis.com/v2/video/publish/',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          upload_id: publishId,
          source_info: { source: 'FILE_UPLOAD' },
          post_info: {
            title: caption,
            privacy_level: 'PUBLIC',
            disable_duet: false,
            disable_stitch: false,
            disable_comment: false,
            brand_organic_optimization: true,
            brand_content_toggle: false,
          },
        }),
      },
    );

    if (!publishResponse.ok) {
      const errorBody = await publishResponse.text();
      return {
        success: false,
        errorMessage: `TikTok publish failed (${publishResponse.status}): ${errorBody}`,
      };
    }

    const publishData = await publishResponse.json();
    return {
      success: true,
      platformPostId: publishData?.data?.publish_id,
      postUrl: `https://www.tiktok.com/@me/video/${publishData?.data?.publish_id}`,
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: `TikTok API upload error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Upload video via browser automation (Playwright).
 * Used as fallback when API is not available.
 */
async function uploadViaBrowser(
  videoPath: string,
  caption: string,
  hashtags: string[],
  sessionCookies: string,
): Promise<UploadResult> {
  try {
    // Dynamic import to avoid requiring playwright when not needed
    const { chromium } = await import('playwright');

    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    });

    // Restore session cookies
    if (sessionCookies) {
      const cookies = JSON.parse(sessionCookies);
      await context.addCookies(cookies);
    }

    const page = await context.newPage();

    try {
      // Navigate to TikTok upload page
      await page.goto('https://www.tiktok.com/upload', {
        waitUntil: 'networkidle',
        timeout: 30000,
      });

      // Check if we need to log in
      const loginButton = page.locator('[data-e2e="top-login-button"], .login-button');
      if (await loginButton.isVisible({ timeout: 5000 }).catch(() => false)) {
        await browser.close();
        return {
          success: false,
          errorMessage: 'TikTok session expired — re-authentication required',
        };
      }

      // Upload video file - TikTok upload uses a file input
      const fileInput = page.locator('input[type="file"]');
      await fileInput.setInputFiles(videoPath);

      // Wait for upload to process
      await page.waitForTimeout(5000);

      // Wait for the "Caption" input and fill it
      const captionInput = page.locator('div[contenteditable="true"]').first();
      if (await captionInput.isVisible({ timeout: 15000 }).catch(() => false)) {
        let captionText = caption;
        if (hashtags.length > 0) {
          captionText += ' ' + hashtags.map((h) => `#${h}`).join(' ');
        }
        await captionInput.fill(captionText);
      }

      // Click "Post" button
      const postButton = page.locator('button:has-text("Post")').first();
      if (await postButton.isVisible({ timeout: 10000 }).catch(() => false)) {
        await postButton.click();
        // Wait for confirmation
        await page.waitForTimeout(5000);
      }

      await browser.close();
      return {
        success: true,
        postUrl: 'https://www.tiktok.com/', // Exact URL unknown via browser automation
      };
    } catch (err) {
      await browser.close();
      return {
        success: false,
        errorMessage: `TikTok browser upload error: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  } catch (err) {
    return {
      success: false,
      errorMessage: `TikTok browser automation setup error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/** Helper: read a file as a Blob */
async function readFileAsBlob(filePath: string): Promise<Blob> {
  const fs = await import('node:fs/promises');
  const buffer = await fs.readFile(filePath);
  return new Blob([buffer]);
}

/**
 * TikTok Platform Connector
 */
export const tiktokConnector: PlatformConnector = {
  platform: 'tiktok',

  async upload(credentials, options: UploadOptions): Promise<UploadResult> {
    const accessToken = credentials.accessToken as string | undefined;
    const sessionCookies = credentials.sessionCookies as string | undefined;
    const useApi = !!(accessToken && credentials.tikTokApiEnabled);

    if (useApi) {
      const result = await uploadViaApi(options.videoPath, options.caption, accessToken);
      if (result.success) return result;
      // Fall through to browser automation if API fails
      console.warn('TikTok API upload failed, falling back to browser automation:', result.errorMessage);
    }

    if (sessionCookies) {
      return uploadViaBrowser(options.videoPath, options.caption, options.hashtags, sessionCookies);
    }

    return {
      success: false,
      errorMessage: 'No valid TikTok credentials (need accessToken or sessionCookies)',
    };
  },

  async checkStatus(platformPostId: string, credentials): Promise<PostStatus> {
    // TikTok API v2 doesn't have a direct status check endpoint for publish status
    // The publish/create endpoint returns immediately with a publish_id
    return 'posted';
  },

  async getEngagement(platformPostId: string, credentials): Promise<EngagementMetrics | null> {
    try {
      const accessToken = credentials.accessToken as string;
      if (!accessToken) return null;

      // GET https://open.tiktokapis.com/v2/video/query/
      const response = await fetch('https://open.tiktokapis.com/v2/video/query/', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: ['id', 'view_count', 'like_count', 'comment_count', 'share_count'],
          filters: { ids: [platformPostId] },
        }),
      });

      if (!response.ok) return null;

      const data = await response.json();
      const video = data?.data?.videos?.[0];
      if (!video) return null;

      return {
        platformPostId,
        views: video.view_count ?? 0,
        likes: video.like_count ?? 0,
        comments: video.comment_count ?? 0,
        shares: video.share_count ?? 0,
        fetchedAt: new Date().toISOString(),
      };
    } catch {
      return null;
    }
  },

  async deletePost(platformPostId: string, credentials): Promise<boolean> {
    try {
      const accessToken = credentials.accessToken as string;
      if (!accessToken) return false;

      const response = await fetch(
        `https://open.tiktokapis.com/v2/video/delete/?video_id=${platformPostId}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
        },
      );

      return response.ok;
    } catch {
      return false;
    }
  },

  async validateConnection(credentials): Promise<boolean> {
    try {
      const accessToken = credentials.accessToken as string;
      if (!accessToken) return false;

      const response = await fetch('https://open.tiktokapis.com/v2/user/info/', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });

      return response.ok;
    } catch {
      return false;
    }
  },
};
