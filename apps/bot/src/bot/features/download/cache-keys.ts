import { createHash } from 'node:crypto';
import { currentLimits } from '@/plus/plan-context';
import { mediaIdentity } from './extract';

export function mediaCacheKeys(url: string, plan = currentLimits().plan) {
  const id = createHash('sha256').update(mediaIdentity(url)).digest('hex');

  return {
    caption: `caption:${plan}:${id}`,
    photos: `photos:${plan}:${id}`,
    video: `video:${plan}:${id}`,
  };
}
