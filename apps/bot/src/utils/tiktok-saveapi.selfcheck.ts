import assert from 'node:assert/strict';
import { ERR_INVALID_TIKTOK_RESPONSE, ERR_VIDEO_DURATION_EXCEEDED } from '@/constants/i18n';
import { parseInstagramSaveApiMedia } from './instagram-saveapi';
import { tiktokSaveApiAttempts } from './saveapi';
import { shouldFallbackTiktokToSaveApi } from './tiktok-saveapi';

assert.equal(tiktokSaveApiAttempts, 1);
assert.equal(shouldFallbackTiktokToSaveApi(new Error(ERR_INVALID_TIKTOK_RESPONSE), true), true);
assert.equal(shouldFallbackTiktokToSaveApi(new Error(ERR_VIDEO_DURATION_EXCEEDED), true), false);
assert.equal(
  shouldFallbackTiktokToSaveApi(new Error('download failed: exceeds 50 bytes'), true),
  false,
);
assert.equal(shouldFallbackTiktokToSaveApi(new Error(ERR_INVALID_TIKTOK_RESPONSE), false), false);

const video = parseInstagramSaveApiMedia({
  medias: [
    { type: 'video', url: 'https://cdn.example/nowm.mp4' },
    { type: 'image', url: 'https://cdn.example/cover.jpg' },
  ],
  meta: { duration: 18, text: 'tiktok caption' },
});

assert.equal(video.videoUrl, 'https://cdn.example/nowm.mp4');
assert.deepEqual(video.images, ['https://cdn.example/cover.jpg']);
assert.equal(video.durationSeconds, 18);
assert.equal(video.caption, 'tiktok caption');

const album = parseInstagramSaveApiMedia({
  medias: [
    { type: 'image', url: 'https://cdn.example/1.jpg' },
    { type: 'image', url: 'https://cdn.example/2.jpg' },
    { type: 'audio', url: 'https://cdn.example/a.mp3' },
  ],
  meta: { title: 'slideshow caption' },
});

assert.equal(album.videoUrl, null);
assert.deepEqual(album.images, ['https://cdn.example/1.jpg', 'https://cdn.example/2.jpg']);
assert.equal(album.caption, 'slideshow caption');
