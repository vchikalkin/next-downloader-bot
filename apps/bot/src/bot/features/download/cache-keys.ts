import { createHash } from 'node:crypto';
import { currentLimits } from '@/plus/plan-context';
import { mediaIdentity } from './extract';

export function mediaCacheKeys(url: string, plan = currentLimits().plan) {
  const id = createHash('sha256').update(mediaIdentity(url)).digest('hex');

  return {
    caption: `caption:${plan}:${id}`,
    photos: `photos:${plan}:${id}`,
    // Plus videos moved from 1080p to 720p; old file_id keys must miss.
    video: plan === 'plus' ? `video:plus:720:${id}` : `video:${plan}:${id}`,
  };
}
