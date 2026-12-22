import assert from 'node:assert/strict';
import { ERR_INVALID_PINTEREST_RESPONSE, ERR_VIDEO_DURATION_EXCEEDED } from '@/constants/i18n';
import { parseInstagramSaveApiMedia } from './instagram-saveapi';
import { shouldFallbackPinterestToSaveApi } from './pinterest-saveapi';
import { pinterestSaveApiAttempts } from './saveapi';

assert.equal(pinterestSaveApiAttempts, 1);
assert.equal(shouldFallbackPinterestToSaveApi(new Error(ERR_INVALID_PINTEREST_RESPONSE), true), true);
assert.equal(shouldFallbackPinterestToSaveApi(new Error(ERR_VIDEO_DURATION_EXCEEDED), true), false);
assert.equal(
  shouldFallbackPinterestToSaveApi(new Error('download failed: exceeds 50 bytes'), true),
  false,
);
assert.equal(shouldFallbackPinterestToSaveApi(new Error(ERR_INVALID_PINTEREST_RESPONSE), false), false);

const image = parseInstagramSaveApiMedia({
  medias: [{ type: 'image', url: 'https://i.pinimg.com/736x/a.jpg' }],
  meta: { title: 'photo pin' },
});

assert.equal(image.videoUrl, null);
assert.deepEqual(image.images, ['https://i.pinimg.com/736x/a.jpg']);
assert.equal(image.caption, 'photo pin');
