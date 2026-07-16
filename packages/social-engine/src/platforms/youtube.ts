/**
 * YouTube Shorts Platform Connector
 *
 * Uses the official YouTube Data API v3 for video upload.
 * YouTube Data API supports resumable uploads which handle large files well.
 *
 * Required scopes: https://www.googleapis.com/auth/youtube.upload
 */

import type { PlatformConnector, UploadOptions, UploadResult } from './base.ts';
import type { PostStatus, EngagementMetrics } from '../types.ts';
import { google } from 'googleapis';

/**
 * Upload a video to YouTube (Shorts format).
 */
async function uploadToYouTube(
  videoPath: string,
  options: UploadOptions,
  accessToken: string,
  refreshToken?: string,
): Promise<UploadResult> {
  try {
    const fs = await import('node:fs');
    const path = await import('node:path');

    // Configure OAuth2 client
    const oauth2Client = new google.auth.OAuth2();
    oauth2Client.setCredentials({
      access_token: accessToken,
      refresh_token: refreshToken,
    });

    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

    // Build tags from hashtags
    const tags = options.hashtags.map((h) => h.replace(/^#/, ''));

    // Determine if this is a Short (vertical video, < 60s or square)
    // YouTube treats videos as Shorts if they are < 60s and vertical/square
    const isShort = true; // All our videos are short-form

    // Build description with affiliate link if present
    let description = options.caption;
    if (options.hashtags.length > 0) {
      description += '\n\n' + options.hashtags.map((h) => `#${h}`).join(' ');
    }
    if (options.affiliateLink) {
      description += `\n\n🔗 ${options.affiliateLink}`;
    }
    if (options.mentions && options.mentions.length > 0) {
      description += '\n' + options.mentions.map((m) => `@${m}`).join(' ');
    }

    // Set up the resumable media upload
    const requestBody: Record<string, unknown> = {
      snippet: {
        title: options.caption.slice(0, 100), // Title max 100 chars
        description: description.slice(0, 5000), // Description max 5000 chars
        tags,
        categoryId: '22', // "People & Blogs" — good default for content creators
      },
      status: {
        privacyStatus: 'public',
        selfDeclaredMadeForKids: false,
      },
    };

    // Add #Shorts tag for Shorts categorization
    if (isShort) {
      (requestBody.snippet as Record<string, unknown>).tags = [
        ...tags,
        'Shorts',
      ];
    }

    const media = {
      body: fs.createReadStream(videoPath),
      mimeType: 'video/*',
    };

    const response = await youtube.videos.insert({
      part: ['snippet', 'status'],
      requestBody,
      media,
    });

    const videoId = response.data.id;
    if (!videoId) {
      return {
        success: false,
        errorMessage: 'YouTube upload succeeded but no video ID returned',
      };
    }

    return {
      success: true,
      platformPostId: videoId,
      postUrl: `https://youtube.com/shorts/${videoId}`,
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      errorMessage: `YouTube upload failed: ${errorMessage}`,
    };
  }
}

/**
 * YouTube Shorts Platform Connector
 */
export const youtubeConnector: PlatformConnector = {
  platform: 'youtube',

  async upload(credentials, options: UploadOptions): Promise<UploadResult> {
    const accessToken = credentials.accessToken as string;
    if (!accessToken) {
      return {
        success: false,
        errorMessage: 'YouTube requires an OAuth access token',
      };
    }

    const refreshToken = credentials.refreshToken as string | undefined;
    return uploadToYouTube(options.videoPath, options, accessToken, refreshToken);
  },

  async checkStatus(platformPostId: string, credentials): Promise<PostStatus> {
    try {
      const accessToken = credentials.accessToken as string;
      if (!accessToken) return 'failed';

      const oauth2Client = new google.auth.OAuth2();
      oauth2Client.setCredentials({
        access_token: accessToken,
        refresh_token: credentials.refreshToken as string,
      });

      const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
      const response = await youtube.videos.list({
        part: ['status'],
        id: [platformPostId],
      });

      const video = response.data.items?.[0];
      if (!video) return 'failed';

      const privacyStatus = video.status?.privacyStatus;
      if (privacyStatus === 'public' || privacyStatus === 'unlisted') {
        return 'posted';
      }
      if (privacyStatus === 'private') {
        return 'pending'; // Processing / scheduled
      }
      return 'failed';
    } catch {
      return 'failed';
    }
  },

  async getEngagement(platformPostId: string, credentials): Promise<EngagementMetrics | null> {
    try {
      const accessToken = credentials.accessToken as string;
      if (!accessToken) return null;

      const oauth2Client = new google.auth.OAuth2();
      oauth2Client.setCredentials({
        access_token: accessToken,
        refresh_token: credentials.refreshToken as string,
      });

      const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
      const response = await youtube.videos.list({
        part: ['statistics'],
        id: [platformPostId],
      });

      const stats = response.data.items?.[0]?.statistics;
      if (!stats) return null;

      return {
        platformPostId,
        views: Number(stats.viewCount ?? 0),
        likes: Number(stats.likeCount ?? 0),
        comments: Number(stats.commentCount ?? 0),
        shares: 0, // YouTube API doesn't directly expose share count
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

      const oauth2Client = new google.auth.OAuth2();
      oauth2Client.setCredentials({
        access_token: accessToken,
        refresh_token: credentials.refreshToken as string,
      });

      const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
      await youtube.videos.delete({ id: platformPostId });
      return true;
    } catch {
      return false;
    }
  },

  async validateConnection(credentials): Promise<boolean> {
    try {
      const accessToken = credentials.accessToken as string;
      if (!accessToken) return false;

      const oauth2Client = new google.auth.OAuth2();
      oauth2Client.setCredentials({ access_token: accessToken });

      const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
      const response = await youtube.channels.list({
        part: ['id'],
        mine: true,
      });
      return !!response.data.items?.length;
    } catch {
      return false;
    }
  },
};
