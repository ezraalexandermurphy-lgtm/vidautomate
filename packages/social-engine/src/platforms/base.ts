/**
 * Base Platform Interface - All platform connectors implement this.
 */

import type { PostJob, PostResult, PostStatus, EngagementMetrics } from '../types.ts';

/** Configuration for a video upload */
export interface UploadOptions {
  videoPath: string;
  caption: string;
  hashtags: string[];
  mentions?: string[];
  affiliateLink?: string;
  /** For scheduled posts */
  publishedAt?: Date;
}

/** Result of a single upload operation */
export interface UploadResult {
  success: boolean;
  platformPostId?: string;
  postUrl?: string;
  errorMessage?: string;
}

/** Interface for platform-specific connectors */
export interface PlatformConnector {
  /** Platform name */
  readonly platform: string;

  /**
   * Upload a video to the platform.
   * May queue the upload and return immediately, or wait for completion.
   */
  upload(credentials: Record<string, unknown>, options: UploadOptions): Promise<UploadResult>;

  /**
   * Check the status of a previously submitted post.
   */
  checkStatus(platformPostId: string, credentials: Record<string, unknown>): Promise<PostStatus>;

  /**
   * Get engagement metrics for a post.
   */
  getEngagement(platformPostId: string, credentials: Record<string, unknown>): Promise<EngagementMetrics | null>;

  /**
   * Delete a post from the platform.
   */
  deletePost(platformPostId: string, credentials: Record<string, unknown>): Promise<boolean>;

  /**
   * Validate that credentials are still valid.
   */
  validateConnection(credentials: Record<string, unknown>): Promise<boolean>;
}
