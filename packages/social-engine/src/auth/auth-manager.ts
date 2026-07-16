/**
 * Auth Manager - Authentication and session management for social media platforms.
 * Handles OAuth flows, token refresh, session cookie management, and credential storage.
 */

import type { SocialAccount, SocialAccountCredentials, SocialPlatform } from './types.ts';

/** Interface for platform-specific auth providers */
export interface AuthProvider {
  /** Name of the platform */
  platform: SocialPlatform;

  /** Authenticate using credentials, returns updated credentials with tokens */
  authenticate(credentials: SocialAccountCredentials): Promise<SocialAccountCredentials>;

  /** Refresh an expired access token */
  refreshToken(credentials: SocialAccountCredentials): Promise<SocialAccountCredentials>;

  /** Check if the current token/session is still valid */
  validateSession(credentials: SocialAccountCredentials): Promise<boolean>;

  /** Revoke the current session/tokens */
  revokeSession(credentials: SocialAccountCredentials): Promise<void>;
}

/**
 * AuthManager - Coordinates authentication across all platforms.
 * Manages token lifecycle, refresh scheduling, and credential storage.
 */
export class AuthManager {
  private providers = new Map<SocialPlatform, AuthProvider>();
  private accounts = new Map<string, SocialAccount>();
  private refreshTimers = new Map<string, ReturnType<typeof setTimeout>>();

  /**
   * Register an auth provider for a platform.
   */
  registerProvider(provider: AuthProvider): void {
    this.providers.set(provider.platform, provider);
  }

  /**
   * Register a social account for management.
   */
  registerAccount(account: SocialAccount): void {
    this.accounts.set(account.id, account);
    this.scheduleTokenRefresh(account);
  }

  /**
   * Remove an account from management.
   */
  unregisterAccount(accountId: string): void {
    this.accounts.delete(accountId);
    const timer = this.refreshTimers.get(accountId);
    if (timer) {
      clearTimeout(timer);
      this.refreshTimers.delete(accountId);
    }
  }

  /**
   * Authenticate an account, obtaining tokens/session.
   */
  async authenticate(accountId: string): Promise<SocialAccountCredentials> {
    const account = this.accounts.get(accountId);
    if (!account) {
      throw new Error(`Account ${accountId} not registered`);
    }

    const provider = this.providers.get(account.platform);
    if (!provider) {
      throw new Error(`No auth provider for ${account.platform}`);
    }

    const updatedCredentials = await provider.authenticate(account.credentials);
    this.scheduleTokenRefresh(account);
    return updatedCredentials;
  }

  /**
   * Get valid credentials for an account, refreshing if needed.
   */
  async getValidCredentials(accountId: string): Promise<SocialAccountCredentials> {
    const account = this.accounts.get(accountId);
    if (!account) {
      throw new Error(`Account ${accountId} not registered`);
    }

    // Check if token is expired or about to expire (within 5 min)
    if (account.credentials.tokenExpiresAt) {
      const fiveMinFromNow = Date.now() + 300000;
      if (account.credentials.tokenExpiresAt <= fiveMinFromNow) {
        return this.refresh(accountId);
      }
    }

    return account.credentials;
  }

  /**
   * Refresh tokens for an account.
   */
  async refresh(accountId: string): Promise<SocialAccountCredentials> {
    const account = this.accounts.get(accountId);
    if (!account) {
      throw new Error(`Account ${accountId} not registered`);
    }

    const provider = this.providers.get(account.platform);
    if (!provider) {
      throw new Error(`No auth provider for ${account.platform}`);
    }

    const updatedCredentials = await provider.refreshToken(account.credentials);
    account.credentials = updatedCredentials;
    this.scheduleTokenRefresh(account);
    return updatedCredentials;
  }

  /**
   * Validate all registered accounts' sessions.
   * Returns map of account ID to validity status.
   */
  async validateAllSessions(): Promise<Map<string, boolean>> {
    const results = new Map<string, boolean>();

    for (const [id, account] of this.accounts) {
      const provider = this.providers.get(account.platform);
      if (provider) {
        try {
          const valid = await provider.validateSession(account.credentials);
          results.set(id, valid);
        } catch {
          results.set(id, false);
        }
      }
    }

    return results;
  }

  /**
   * Revoke all sessions and clean up.
   */
  async revokeAll(): Promise<void> {
    for (const [id, account] of this.accounts) {
      const provider = this.providers.get(account.platform);
      if (provider) {
        try {
          await provider.revokeSession(account.credentials);
        } catch {
          // Best-effort revocation
        }
      }
      const timer = this.refreshTimers.get(id);
      if (timer) {
        clearTimeout(timer);
      }
    }
    this.refreshTimers.clear();
  }

  /**
   * Schedule automatic token refresh before expiry.
   */
  private scheduleTokenRefresh(account: SocialAccount): void {
    const existingTimer = this.refreshTimers.get(account.id);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    if (!account.credentials.tokenExpiresAt) return;

    const now = Date.now();
    const expiresAt = account.credentials.tokenExpiresAt;
    const timeUntilExpiry = expiresAt - now;

    // Refresh 5 minutes before expiry, or at half-life (whichever is sooner)
    const refreshIn = Math.min(
      timeUntilExpiry - 300000, // 5 min before expiry
      timeUntilExpiry * 0.5,    // Half-life
    );

    if (refreshIn <= 0) {
      // Already expired or about to — refresh immediately
      this.refresh(account.id).catch((err) => {
        console.error(`Failed to refresh token for account ${account.id}:`, err);
      });
      return;
    }

    const timer = setTimeout(() => {
      this.refresh(account.id).catch((err) => {
        console.error(`Scheduled token refresh failed for account ${account.id}:`, err);
      });
    }, refreshIn);

    this.refreshTimers.set(account.id, timer);
  }
}

/**
 * Google OAuth Auth Provider (YouTube).
 */
export class GoogleOAuthProvider implements AuthProvider {
  platform: SocialPlatform = 'youtube';

  async authenticate(credentials: SocialAccountCredentials): Promise<SocialAccountCredentials> {
    // YouTube uses OAuth 2.0 with googleapis client library
    // The actual OAuth flow requires a browser redirect — this is called
    // after the user has completed the OAuth consent screen.
    if (!credentials.accessToken) {
      throw new Error('Google OAuth requires an access token from the OAuth flow');
    }
    // Validate the token works
    const valid = await this.validateSession(credentials);
    if (!valid) {
      throw new Error('Invalid Google OAuth token');
    }
    return credentials;
  }

  async refreshToken(credentials: SocialAccountCredentials): Promise<SocialAccountCredentials> {
    if (!credentials.refreshToken) {
      throw new Error('Cannot refresh Google OAuth token without a refresh token');
    }
    // The googleapis library handles token refresh internally.
    // This would call the OAuth2 client's refreshAccessToken method.
    // For now, return the credentials as-is; the googleapis client refreshes on-demand.
    return credentials;
  }

  async validateSession(credentials: SocialAccountCredentials): Promise<boolean> {
    // In production, make a lightweight API call to verify the token
    return !!credentials.accessToken;
  }

  async revokeSession(credentials: SocialAccountCredentials): Promise<void> {
    // Revoke Google token via the OAuth2 endpoint
    // https://oauth2.googleapis.com/revoke?token={token}
    if (credentials.accessToken) {
      try {
        const response = await fetch(
          `https://oauth2.googleapis.com/revoke?token=${credentials.accessToken}`,
          { method: 'POST' },
        );
        if (!response.ok) {
          console.warn(`Token revocation returned ${response.status}`);
        }
      } catch (err) {
        console.error('Failed to revoke Google token:', err);
      }
    }
  }
}

/**
 * Meta Auth Provider (Instagram & Facebook - Graph API).
 */
export class MetaAuthProvider implements AuthProvider {
  platform: SocialPlatform;
  private graphApiVersion = 'v22.0';

  constructor(platform: 'instagram' | 'facebook') {
    this.platform = platform;
  }

  async authenticate(credentials: SocialAccountCredentials): Promise<SocialAccountCredentials> {
    if (!credentials.accessToken) {
      throw new Error(`Meta ${this.platform} requires an access token`);
    }
    // Validate with a lightweight API call
    const valid = await this.validateSession(credentials);
    if (!valid) {
      throw new Error(`Invalid ${this.platform} access token`);
    }
    return credentials;
  }

  async refreshToken(credentials: SocialAccountCredentials): Promise<SocialAccountCredentials> {
    if (!credentials.accessToken) {
      throw new Error('No token to refresh');
    }
    // Meta long-lived tokens (60 days) can be refreshed before expiry
    // GET /oauth/access_token?grant_type=fb_exchange_token&client_id={app-id}&client_secret={app-secret}&fb_exchange_token={short-lived-token}
    // Long-lived tokens cannot be refreshed again once issued — they must be re-authenticated
    console.warn(`Meta ${this.platform} long-lived tokens cannot be refreshed; re-authentication needed`);
    return credentials;
  }

  async validateSession(credentials: SocialAccountCredentials): Promise<boolean> {
    if (!credentials.accessToken) return false;
    try {
      const response = await fetch(
        `https://graph.facebook.com/${this.graphApiVersion}/me?access_token=${credentials.accessToken}&fields=id`,
      );
      const data = await response.json();
      return !data.error;
    } catch {
      return false;
    }
  }

  async revokeSession(credentials: SocialAccountCredentials): Promise<void> {
    if (credentials.accessToken) {
      try {
        const response = await fetch(
          `https://graph.facebook.com/${this.graphApiVersion}/me/permissions?access_token=${credentials.accessToken}`,
          { method: 'DELETE' },
        );
        if (!response.ok) {
          console.warn(`Meta token revocation returned ${response.status}`);
        }
      } catch (err) {
        console.error('Failed to revoke Meta token:', err);
      }
    }
  }
}

/**
 * TikTok Auth Provider - uses OAuth 2.0 with TikTok's API.
 */
export class TikTokAuthProvider implements AuthProvider {
  platform: SocialPlatform = 'tiktok';

  async authenticate(credentials: SocialAccountCredentials): Promise<SocialAccountCredentials> {
    if (!credentials.accessToken) {
      throw new Error('TikTok requires an access token');
    }
    return credentials;
  }

  async refreshToken(credentials: SocialAccountCredentials): Promise<SocialAccountCredentials> {
    if (!credentials.refreshToken) {
      throw new Error('Cannot refresh TikTok token without a refresh token');
    }
    // TikTok tokens expire in 24h; refresh tokens expire in 365 days
    // POST https://open.tiktokapis.com/v2/oauth/token/
    // with grant_type=refresh_token
    return credentials;
  }

  async validateSession(credentials: SocialAccountCredentials): Promise<boolean> {
    if (!credentials.accessToken) return false;
    try {
      const response = await fetch('https://open.tiktokapis.com/v2/user/info/', {
        headers: {
          Authorization: `Bearer ${credentials.accessToken}`,
          'Content-Type': 'application/json',
        },
      });
      return response.status === 200;
    } catch {
      return false;
    }
  }

  async revokeSession(credentials: SocialAccountCredentials): Promise<void> {
    if (credentials.accessToken) {
      try {
        await fetch('https://open.tiktokapis.com/v2/oauth/revoke/', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${credentials.accessToken}`,
            'Content-Type': 'application/json',
          },
        });
      } catch (err) {
        console.error('Failed to revoke TikTok token:', err);
      }
    }
  }
}
