/**
 * Facebook Video Platform Connector
 *
 * Uses the Meta Graph API (v22.0) for publishing videos to
 * Facebook Pages and timelines.
 *
 * Required permissions: pages_manage_posts, pages_read_engagement, publish_video
 */

import type { PlatformConnector, UploadOptions, UploadResult } from './base.ts';
import type { PostStatus, EngagementMetrics } from '../types.ts';

const GRAPH_API_VERSION = 'v22.0';
const GRAPH_API_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

/**
 * Upload a video to Facebook via the Graph API using resumable upload.
 */
async function uploadToFacebook(
  videoPath: string,
  options: UploadOptions,
  accessToken: string,
  pageId: string,
): Promise<UploadResult> {
  try {
    const fs = await import('node:fs');
    const path = await import('node:path');

    const fileName = path.basename(videoPath);
    const fileSize = (await fs.promises.stat(videoPath)).size;

    const description = buildDescription(options);

    // Step 1: Start a resumable upload session
    const startResponse = await fetch(
      `${GRAPH_API_BASE}/${pageId}/videos`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_token: accessToken,
          upload_phase: 'start',
          file_size: fileSize,
        }),
      },
    );

    const startData = await startResponse.json();

    if (!startResponse.ok) {
      return {
        success: false,
        errorMessage: `Facebook upload start failed: ${
          startData?.error?.message ?? startResponse.statusText
        }`,
      };
    }

    const uploadSessionId = startData.upload_session_id;
    const startOffset = startData.start_offset ?? 0;
    const endOffset = startData.end_offset ?? fileSize;

    if (!uploadSessionId) {
      return {
        success: false,
        errorMessage: 'Facebook did not return an upload session ID',
      };
    }

    // Step 2: Upload the video file in chunks
    const fileBuffer = await fs.promises.readFile(videoPath);
    const chunkSize = 10 * 1024 * 1024; // 10MB chunks

    for (let offset = startOffset; offset < fileSize; offset += chunkSize) {
      const chunkEnd = Math.min(offset + chunkSize, fileSize);
      const chunk = fileBuffer.subarray(offset, chunkEnd);

      const chunkResponse = await fetch(
        `${GRAPH_API_BASE}/${pageId}/videos`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `OAuth ${accessToken}`,
          },
          body: JSON.stringify({
            upload_phase: 'transfer',
            upload_session_id: uploadSessionId,
            start_offset: offset,
            video_file_chunk: chunk.toString('base64'),
          }),
        },
      );

      if (!chunkResponse.ok) {
        const chunkError = await chunkResponse.json();
        return {
          success: false,
          errorMessage: `Facebook chunk upload failed at offset ${offset}: ${
            chunkError?.error?.message ?? chunkResponse.statusText
          }`,
        };
      }
    }

    // Step 3: Finish the upload and publish
    const finishResponse = await fetch(
      `${GRAPH_API_BASE}/${pageId}/videos`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_token: accessToken,
          upload_phase: 'finish',
          upload_session_id: uploadSessionId,
          title: options.caption.slice(0, 100),
          description: description.slice(0, 5000),
        }),
      },
    );

    const finishData = await finishResponse.json();

    if (!finishResponse.ok) {
      return {
        success: false,
        errorMessage: `Facebook upload finish failed: ${
          finishData?.error?.message ?? finishResponse.statusText
        }`,
      };
    }

    const videoId = finishData.id;

    return {
      success: true,
      platformPostId: videoId,
      postUrl: `https://www.facebook.com/watch/?v=${videoId}`,
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: `Facebook upload error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Upload a video directly (simpler approach for smaller files).
 */
async function uploadDirect(
  videoPath: string,
  options: UploadOptions,
  accessToken: string,
  pageId: string,
): Promise<UploadResult> {
  try {
    const fs = await import('node:fs');
    const path = await import('node:path');

    const description = buildDescription(options);

    // Use multipart upload
    const boundary = `----FormBoundary${Math.random().toString(36).slice(2)}`;
    const videoFile = await fs.promises.readFile(videoPath);
    const fileName = path.basename(videoPath);

    // Build multipart body
    const bodyParts: string[] = [];
    bodyParts.push(`--${boundary}`);
    bodyParts.push('Content-Disposition: form-data; name="access_token"');
    bodyParts.push('');
    bodyParts.push(accessToken);

    bodyParts.push(`--${boundary}`);
    bodyParts.push('Content-Disposition: form-data; name="title"');
    bodyParts.push('');
    bodyParts.push(options.caption.slice(0, 100));

    bodyParts.push(`--${boundary}`);
    bodyParts.push('Content-Disposition: form-data; name="description"');
    bodyParts.push('');
    bodyParts.push(description);

    bodyParts.push(`--${boundary}`);
    bodyParts.push(`Content-Disposition: form-data; name="source"; filename="${fileName}"`);
    bodyParts.push('Content-Type: video/mp4');
    bodyParts.push('');

    const bodyHead = bodyParts.join('\r\n');
    const bodyTail = `\r\n--${boundary}--\r\n`;

    const encoder = new TextEncoder();
    const headBuffer = encoder.encode(bodyHead);
    const tailBuffer = encoder.encode(bodyTail);

    const fullBody = new Uint8Array(headBuffer.length + videoFile.length + tailBuffer.length);
    fullBody.set(headBuffer, 0);
    fullBody.set(videoFile, headBuffer.length);
    fullBody.set(tailBuffer, headBuffer.length + videoFile.length);

    const response = await fetch(
      `${GRAPH_API_BASE}/${pageId}/videos`,
      {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
        },
        body: fullBody,
      },
    );

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        errorMessage: `Facebook direct upload failed: ${
          data?.error?.message ?? response.statusText
        }`,
      };
    }

    const videoId = data.id;
    return {
      success: true,
      platformPostId: videoId,
      postUrl: `https://www.facebook.com/watch/?v=${videoId}`,
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: `Facebook direct upload error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Build description text.
 */
function buildDescription(options: UploadOptions): string {
  let desc = options.caption;
  if (options.hashtags.length > 0) {
    desc += '\n\n' + options.hashtags.map((h) => `#${h}`).join(' ');
  }
  if (options.affiliateLink) {
    desc += `\n\n🔗 ${options.affiliateLink}`;
  }
  if (options.mentions && options.mentions.length > 0) {
    desc += '\n' + options.mentions.map((m) => `@${m}`).join(' ');
  }
  return desc;
}

/**
 * Facebook Video Platform Connector
 */
export const facebookConnector: PlatformConnector = {
  platform: 'facebook',

  async upload(credentials, options: UploadOptions): Promise<UploadResult> {
    const accessToken = credentials.accessToken as string;
    const pageId = credentials.pageId as string;

    if (!accessToken) {
      return {
        success: false,
        errorMessage: 'Facebook requires an access token',
      };
    }
    if (!pageId) {
      return {
        success: false,
        errorMessage: 'Facebook requires a Page ID (pageId)',
      };
    }

    // Try resumable upload first, fall back to direct
    const result = await uploadToFacebook(options.videoPath, options, accessToken, pageId);
    if (!result.success && result.errorMessage?.includes('start')) {
      // Session start failed; try direct upload
      return uploadDirect(options.videoPath, options, accessToken, pageId);
    }

    return result;
  },

  async checkStatus(platformPostId: string, credentials): Promise<PostStatus> {
    try {
      const accessToken = credentials.accessToken as string;
      if (!accessToken) return 'failed';

      const response = await fetch(
        `${GRAPH_API_BASE}/${platformPostId}?fields=status&access_token=${accessToken}`,
      );

      if (!response.ok) return 'failed';

      const data = await response.json();
      const status = data.status?.video_status;
      if (status === 'ready') return 'posted';
      if (status === 'processing') return 'pending';
      return status === 'error' ? 'failed' : 'posted';
    } catch {
      return 'failed';
    }
  },

  async getEngagement(platformPostId: string, credentials): Promise<EngagementMetrics | null> {
    try {
      const accessToken = credentials.accessToken as string;
      if (!accessToken) return null;

      const response = await fetch(
        `${GRAPH_API_BASE}/${platformPostId}?fields=likes.summary(true).limit(0),comments.summary(true).limit(0),shares&access_token=${accessToken}`,
      );

      if (!response.ok) return null;

      const data = await response.json();

      return {
        platformPostId,
        views: 0, // Facebook Graph API doesn't expose views for videos via this field
        likes: data.likes?.summary?.total_count ?? 0,
        comments: data.comments?.summary?.total_count ?? 0,
        shares: data.shares?.count ?? 0,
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
        `${GRAPH_API_BASE}/${platformPostId}?access_token=${accessToken}`,
        { method: 'DELETE' },
      );

      return response.ok;
    } catch {
      return false;
    }
  },

  async validateConnection(credentials): Promise<boolean> {
    try {
      const accessToken = credentials.accessToken as string;
      const pageId = credentials.pageId as string;

      if (!accessToken || !pageId) return false;

      const response = await fetch(
        `${GRAPH_API_BASE}/${pageId}?fields=id,name&access_token=${accessToken}`,
      );

      return response.ok;
    } catch {
      return false;
    }
  },
};
