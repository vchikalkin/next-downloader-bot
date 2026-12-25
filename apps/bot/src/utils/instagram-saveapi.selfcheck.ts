import assert from 'node:assert/strict';
import { ERR_INVALID_INSTAGRAM_RESPONSE, ERR_VIDEO_DURATION_EXCEEDED } from '@/constants/i18n';
import { runWithPlan } from '@/plus/plan-context';
import {
  parseInstagramSaveApiMedia,
  shouldFallbackInstagramToSaveApi,
} from './instagram-saveapi';
import { instagramSaveApiAttempts, youtubeSaveApiAttempts } from './saveapi';

assert.equal(instagramSaveApiAttempts, 1);
assert.equal(youtubeSaveApiAttempts, 1);

assert.equal(shouldFallbackInstagramToSaveApi(new Error(ERR_INVALID_INSTAGRAM_RESPONSE), true), true);
assert.equal(shouldFallbackInstagramToSaveApi(new Error('download failed: 403'), true), true);
assert.equal(shouldFallbackInstagramToSaveApi(new Error('download timed out'), true), true);
assert.equal(shouldFallbackInstagramToSaveApi(new Error('fetch failed'), true), true);
assert.equal(shouldFallbackInstagramToSaveApi(new Error(ERR_VIDEO_DURATION_EXCEEDED), true), false);
assert.equal(
  shouldFallbackInstagramToSaveApi(new Error('download failed: exceeds 50 bytes'), true),
  false,
);
assert.equal(shouldFallbackInstagramToSaveApi(new Error('saveapi duration unknown'), true), false);
assert.equal(shouldFallbackInstagramToSaveApi(new Error(ERR_INVALID_INSTAGRAM_RESPONSE), false), false);

const video = parseInstagramSaveApiMedia({
  medias: [
    { type: 'video', url: 'https://cdn.example/video.mp4' },
    { type: 'image', url: 'https://cdn.example/cover.jpg' },
  ],
  meta: { duration: 17, text: 'reel caption' },
});

assert.equal(video.videoUrl, 'https://cdn.example/video.mp4');
assert.deepEqual(video.images, ['https://cdn.example/cover.jpg']);
assert.equal(video.durationSeconds, 17);
assert.equal(video.caption, 'reel caption');

const ranked = parseInstagramSaveApiMedia({
  medias: [
    { type: 'video', url: 'https://cdn.example/480.mp4', width: 480 },
    { type: 'video', url: 'https://cdn.example/720.mp4', width: 720 },
    { type: 'video', url: 'https://cdn.example/1080.mp4', width: 1080 },
  ],
});

assert.equal(ranked.videoUrl, 'https://cdn.example/720.mp4');
assert.deepEqual(ranked.videoUrls, ['https://cdn.example/720.mp4']);

const plusRanked = await runWithPlan('plus', () => {
  return Promise.resolve(
    parseInstagramSaveApiMedia({
      medias: [
        { type: 'video', url: 'https://cdn.example/480.mp4', width: 480 },
        { type: 'video', url: 'https://cdn.example/720.mp4', width: 720 },
        { type: 'video', url: 'https://cdn.example/1080.mp4', width: 1080 },
      ],
    }),
  );
});

assert.equal(plusRanked.videoUrl, 'https://cdn.example/1080.mp4');
assert.deepEqual(plusRanked.videoUrls, [
  'https://cdn.example/1080.mp4',
  'https://cdn.example/720.mp4',
  'https://cdn.example/480.mp4',
]);

const album = parseInstagramSaveApiMedia({
  medias: [
    { type: 'image', url: 'https://cdn.example/1.jpg' },
    { type: 'image', url: 'https://cdn.example/2.jpg' },
  ],
  meta: { duration: null, title: 'album caption' },
});

assert.equal(album.videoUrl, null);
assert.deepEqual(album.images, ['https://cdn.example/1.jpg', 'https://cdn.example/2.jpg']);
assert.equal(album.durationSeconds, null);
assert.equal(album.caption, 'album caption');

const empty = parseInstagramSaveApiMedia({ medias: [{ type: 'audio', url: 'https://cdn.example/a.mp3' }] });

assert.equal(empty.videoUrl, null);
assert.deepEqual(empty.images, []);
