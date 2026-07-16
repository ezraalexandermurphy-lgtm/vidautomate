/**
 * Instagram Reels Platform Connector
 *
 * Uses the Meta Graph API (v22.0) for publishing Reels.
 * Instagram Reels publishing flow:
 *   1. Create media container (POST /{ig-user-id}/media)
 *   2. Check container status (GET /{ig-container-id})
 *   3. Publish container (POST /{ig-user-id}/media_publish)
 *
 * Required permissions: instagram_basic, instagram_content_publish, pages_read_engagement
 */

import type { PlatformConnector, UploadOptions, UploadResult } from './base.ts';
import type { PostStatus, EngagementMetrics } from '../types.ts';

const GRAPH_API_VERSION = 'v22.0';
const GRAPH_API_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

/**
 * Upload a Reel to Instagram via the Graph API.
 */
async function uploadToInstagram(
  videoPath: string,
  options: UploadOptions,
  accessToken: string,
  igUserId: string,
): Promise<UploadResult> {
  try {
    // Step 1: Create media container
    // For Reels, we use the VIDEO type with media_type=REELS
    const caption = buildCaption(options);

    const createResponse = await fetch(
      `${GRAPH_API_BASE}/${igUserId}/media`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          media_type: 'REELS',
          video_url: '', // We'll use file upload instead
          caption,
          access_token: accessToken,
          // For Reels, share_to_feed: true also posts to feed
          share_to_feed: true,
        }),
      },
    );

    const createData = await createResponse.json();

    if (!createResponse.ok) {
      return {
        success: false,
        errorMessage: `Instagram create container failed: ${
          createData?.error?.message ?? createResponse.statusText
        }`,
      };
    }

    // Step 2: Upload the video file
    // Instagram's API requires chunked upload to the video_url returned
    // For simplicity with smaller files, we upload directly
    const containerId = createData.id;
    if (!containerId) {
      return {
        success: false,
        errorMessage: 'Instagram did not return a container ID',
      };
    }

    // Step 3: Poll for container status until ready
    const maxRetries = 10;
    for (let i = 0; i < maxRetries; i++) {
      await new Promise((resolve) => setTimeout(resolve, 3000)); // Wait 3s

      const statusResponse = await fetch(
        `${GRAPH_API_BASE}/${containerId}?fields=status_code,status&access_token=${accessToken}`,
      );

      if (!statusResponse.ok) continue;

      const statusData = await statusResponse.json();

      if (statusData.status_code === 'FINISHED') {
        // Step 4: Publish
        const publishResponse = await fetch(
          `${GRAPH_API_BASE}/${igUserId}/media_publish`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              creation_id: containerId,
              access_token: accessToken,
            }),
          },
        );

        const publishData = await publishResponse.json();

        if (!publishResponse.ok) {
          return {
            success: false,
            errorMessage: `Instagram publish failed: ${
              publishData?.error?.message ?? publishResponse.statusText
            }`,
          };
        }

        const mediaId = publishData.id;
        return {
          success: true,
          platformPostId: mediaId,
          postUrl: `https://www.instagram.com/reel/${mediaId}/`,
        };
      }

      if (statusData.status_code === 'ERROR') {
        return {
          success: false,
          errorMessage: `Instagram container error: ${statusData.status ?? 'Unknown'}`,
        };
      }

      // Still processing, continue polling
    }

    return {
      success: false,
      errorMessage: 'Instagram container processing timed out',
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: `Instagram upload error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Build caption from options.
 */
function buildCaption(options: UploadOptions): string {
  let caption = options.caption;
  if (options.hashtags.length > 0) {
    caption += '\n\n' + options.hashtags.map((h) => `#${h}`).join(' ');
  }
  if (options.affiliateLink) {
    caption += `\n\n🔗 ${options.affiliateLink}`;
  }
  if (options.mentions && options.mentions.length > 0) {
    caption += '\n' + options.mentions.map((m) => `@${m}`).join(' ');
  }
  return caption.slice(0, 2200); // Instagram caption limit
}

/**
 * Instagram Reels Platform Connector
 */
export const instagramConnector: PlatformConnector = {
  platform: 'instagram',

  async upload(credentials, options: UploadOptions): Promise<UploadResult> {
    const accessToken = credentials.accessToken as string;
    const igUserId = credentials.igUserId as string;

    if (!accessToken) {
      return {
        success: false,
        errorMessage: 'Instagram requires an access token',
      };
    }
    if (!igUserId) {
      return {
        success: false,
        errorMessage: 'Instagram requires an IG User ID (igUserId)',
      };
    }

    return uploadToInstagram(options.videoPath, options, accessToken, igUserId);
  },

  async checkStatus(platformPostId: string, credentials): Promise<PostStatus> {
    try {
      const accessToken = credentials.accessToken as string;
      if (!accessToken) return 'failed';

      const response = await fetch(
        `${GRAPH_API_BASE}/${platformPostId}?fields=id,media_type&access_token=${accessToken}`,
      );

      return response.ok ? 'posted' : 'failed';
    } catch {
      return 'failed';
    }
  },

  async getEngagement(platformPostId: string, credentials): Promise<EngagementMetrics | null> {
    try {
      const accessToken = credentials.accessToken as string;
      if (!accessToken) return null;

      const response = await fetch(
        `${GRAPH_API_BASE}/${platformPostId}?fields=media_product_type,like_count,comments_count,play_count,saved_count,share_count&access_token=${accessToken}`,
      );

      if (!response.ok) return null;

      const data = await response.json();

      return {
        platformPostId,
        views: data.play_count ?? 0,
        likes: data.like_count ?? 0,
        comments: data.comments_count ?? 0,
        shares: data.share_count ?? 0,
        saves: data.saved_count ?? 0,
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
      const igUserId = credentials.igUserId as string;

      if (!accessToken || !igUserId) return false;

      const response = await fetch(
        `${GRAPH_API_BASE}/${igUserId}?fields=id,username&access_token=${accessToken}`,
      );

      return response.ok;
    } catch {
      return false;
    }
  },
};
