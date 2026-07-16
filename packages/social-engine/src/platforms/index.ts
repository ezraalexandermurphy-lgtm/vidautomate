/**
 * Platform Connectors Index
 */

export type { PlatformConnector, UploadOptions, UploadResult } from './base.ts';
export { tiktokConnector } from './tiktok.ts';
export { youtubeConnector } from './youtube.ts';
export { instagramConnector } from './instagram.ts';
export { facebookConnector } from './facebook.ts';

import type { PlatformConnector } from './base.ts';
import type { SocialPlatform } from '../types.ts';
import { tiktokConnector } from './tiktok.ts';
import { youtubeConnector } from './youtube.ts';
import { instagramConnector } from './instagram.ts';
import { facebookConnector } from './facebook.ts';

/**
 * Map of platform -> connector
 */
export const platformConnectors: Record<SocialPlatform, PlatformConnector> = {
  tiktok: tiktokConnector,
  youtube: youtubeConnector,
  instagram: instagramConnector,
  facebook: facebookConnector,
};

/**
 * Get the connector for a given platform.
 */
export function getConnector(platform: SocialPlatform): PlatformConnector {
  const connector = platformConnectors[platform];
  if (!connector) {
    throw new Error(`No connector available for platform: ${platform}`);
  }
  return connector;
}
