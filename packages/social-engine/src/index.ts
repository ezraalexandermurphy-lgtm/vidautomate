/**
 * Social Media Automation Engine - Main Entry Point
 *
 * Provides a unified API for:
 * - Managing social media accounts across all platforms
 * - Uploading and scheduling video posts
 * - Tracking post status and engagement metrics
 * - Rate limiting and account safety
 */

export * from './types.ts';
export * from './rate-limiter.ts';
export * from './scheduler.ts';
export * from './tracker.ts';
export * from './platforms/index.ts';
export { AuthManager, GoogleOAuthProvider, MetaAuthProvider, TikTokAuthProvider } from './auth/auth-manager.ts';
export type { AuthProvider } from './auth/auth-manager.ts';

import type {
  SocialAccount,
  SocialPlatform,
  PostJob,
  PostResult,
  PostStatus,
} from './types.ts';
import { checkRateLimit, recordPost, getNextAvailableTime } from './rate-limiter.ts';
import { getConnector, type UploadOptions } from './platforms/index.ts';
import { registerPostJob, updatePostStatus, recordPostResult } from './tracker.ts';
import { AuthManager } from './auth/auth-manager.ts';

/**
 * SocialEngine - Unified interface for social media automation.
 */
export class SocialEngine {
  private accounts = new Map<string, SocialAccount>();
  private authManager: AuthManager;

  constructor() {
    this.authManager = new AuthManager();
  }

  /**
   * Register a social media account for use.
   */
  registerAccount(account: SocialAccount): void {
    this.accounts.set(account.id, account);
    this.authManager.registerAccount(account);
  }

  /**
   * Remove a social media account.
   */
  removeAccount(accountId: string): void {
    this.accounts.delete(accountId);
    this.authManager.unregisterAccount(accountId);
  }

  /**
   * Get a registered account by ID.
   */
  getAccount(accountId: string): SocialAccount | undefined {
    return this.accounts.get(accountId);
  }

  /**
   * Get all registered accounts, optionally filtered by platform.
   */
  getAccounts(platform?: SocialPlatform): SocialAccount[] {
    const all = Array.from(this.accounts.values());
    return platform ? all.filter((a) => a.platform === platform) : all;
  }

  /**
   * Post a video to a social media platform.
   * Checks rate limits first, then uploads.
   */
  async postVideo(job: PostJob): Promise<PostResult> {
    const account = this.accounts.get(job.accountId);
    if (!account) {
      return {
        jobId: job.id,
        platformPostId: '',
        postUrl: '',
        success: false,
        errorMessage: `Account ${job.accountId} not registered`,
        postedAt: new Date().toISOString(),
      };
    }

    // Check rate limit
    const limitCheck = checkRateLimit(account);
    if (!limitCheck.allowed) {
      return {
        jobId: job.id,
        platformPostId: '',
        postUrl: '',
        success: false,
        errorMessage: limitCheck.reason ?? 'Rate limit exceeded',
        postedAt: new Date().toISOString(),
      };
    }

    // Register the job
    registerPostJob(job);
    updatePostStatus(job.id, 'uploading');

    try {
      // Get valid credentials
      const credentials = await this.authManager.getValidCredentials(job.accountId);

      // Get the platform connector
      const connector = getConnector(account.platform);

      // Upload
      const uploadOptions: UploadOptions = {
        videoPath: job.videoPath,
        caption: job.caption,
        hashtags: job.hashtags,
        mentions: job.mentions,
        affiliateLink: job.affiliateLink,
      };

      const result = await connector.upload(
        credentials as unknown as Record<string, unknown>,
        uploadOptions,
      );

      if (result.success) {
        // Record the post and update tracking
        recordPost(account);

        const postResult: PostResult = {
          jobId: job.id,
          platformPostId: result.platformPostId ?? '',
          postUrl: result.postUrl ?? '',
          success: true,
          postedAt: new Date().toISOString(),
        };

        recordPostResult(postResult);
        updatePostStatus(job.id, 'posted');

        return postResult;
      } else {
        updatePostStatus(job.id, 'failed', result.errorMessage);

        return {
          jobId: job.id,
          platformPostId: '',
          postUrl: '',
          success: false,
          errorMessage: result.errorMessage ?? 'Unknown upload error',
          postedAt: new Date().toISOString(),
        };
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      updatePostStatus(job.id, 'failed', errorMessage);

      return {
        jobId: job.id,
        platformPostId: '',
        postUrl: '',
        success: false,
        errorMessage,
        postedAt: new Date().toISOString(),
      };
    }
  }

  /**
   * Post a video immediately (convenience method).
   */
  async postNow(
    accountId: string,
    videoPath: string,
    caption: string,
    hashtags: string[] = [],
    options?: {
      mentions?: string[];
      affiliateLink?: string;
    },
  ): Promise<PostResult> {
    const job: PostJob = {
      id: crypto.randomUUID(),
      platform: this.accounts.get(accountId)?.platform ?? 'youtube',
      accountId,
      videoPath,
      caption,
      hashtags,
      mentions: options?.mentions,
      affiliateLink: options?.affiliateLink,
      isScheduled: false,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    return this.postVideo(job);
  }

  /**
   * Schedule a video for future posting.
   */
  scheduleVideo(
    accountId: string,
    videoPath: string,
    caption: string,
    scheduledAt: string,
    hashtags: string[] = [],
    options?: {
      mentions?: string[];
      affiliateLink?: string;
    },
  ): PostJob {
    const account = this.accounts.get(accountId);
    if (!account) {
      throw new Error(`Account ${accountId} not registered`);
    }

    const job: PostJob = {
      id: crypto.randomUUID(),
      platform: account.platform,
      accountId,
      videoPath,
      caption,
      hashtags,
      mentions: options?.mentions,
      affiliateLink: options?.affiliateLink,
      isScheduled: true,
      scheduledAt,
      status: 'scheduled',
      createdAt: new Date().toISOString(),
    };

    registerPostJob(job);
    return job;
  }

  /**
   * Get the next available posting time for an account.
   */
  getNextPostTime(accountId: string): number {
    const account = this.accounts.get(accountId);
    if (!account) {
      throw new Error(`Account ${accountId} not registered`);
    }
    return getNextAvailableTime(account);
  }

  /**
   * Validate all account connections.
   */
  async validateAllConnections(): Promise<Map<string, boolean>> {
    const results = new Map<string, boolean>();

    for (const [id, account] of this.accounts) {
      try {
        const connector = getConnector(account.platform);
        const credentials = account.credentials as unknown as Record<string, unknown>;
        const valid = await connector.validateConnection(credentials);
        results.set(id, valid);
      } catch {
        results.set(id, false);
      }
    }

    return results;
  }

  /**
   * Get the auth manager (for advanced auth operations).
   */
  getAuthManager(): AuthManager {
    return this.authManager;
  }
}

/**
 * Create a new SocialEngine instance with default configuration.
 */
export function createSocialEngine(): SocialEngine {
  return new SocialEngine();
}
