import assert from 'node:assert/strict';
import {
  ERR_INVALID_INSTAGRAM_RESPONSE,
  ERR_VIDEO_DURATION_EXCEEDED,
} from '@/constants/i18n';
import { isInstagramDownloadFailure, pickInstagramSaveApiMedia } from './instagram-saveapi';

assert.equal(isInstagramDownloadFailure(new Error(ERR_INVALID_INSTAGRAM_RESPONSE)), true);
assert.equal(isInstagramDownloadFailure(new Error('download failed: 403')), true);
assert.equal(isInstagramDownloadFailure(new Error('download timed out')), true);
assert.equal(isInstagramDownloadFailure(new Error('fetch failed')), true);
assert.equal(isInstagramDownloadFailure(new Error('fetch failed (ECONNRESET)')), true);
assert.equal(isInstagramDownloadFailure(new Error(ERR_VIDEO_DURATION_EXCEEDED)), false);
assert.equal(
  isInstagramDownloadFailure(new Error('download failed: exceeds 52428800 bytes')),
  false,
);
assert.equal(isInstagramDownloadFailure(new Error('saveapi duration unknown')), false);
assert.equal(isInstagramDownloadFailure('boom'), false);

assert.deepEqual(
  pickInstagramSaveApiMedia({
    medias: [
      { type: 'video', url: 'https://cdn.example/reel.mp4' },
      { type: 'image', url: 'https://cdn.example/cover.jpg' },
    ],
    meta: { duration: 14, text: 'reel caption' },
    type: 'video',
  }),
  {
    caption: 'reel caption',
    images: [],
    videoDuration: 14,
    videoUrl: 'https://cdn.example/reel.mp4',
  },
);

assert.deepEqual(
  pickInstagramSaveApiMedia({
    medias: [
      { type: 'image', url: 'https://cdn.example/1.jpg' },
      { type: 'image', url: 'https://cdn.example/2.jpg' },
    ],
    meta: { title: 'photo post' },
    type: 'image',
  }),
  {
    caption: 'photo post',
    images: ['https://cdn.example/1.jpg', 'https://cdn.example/2.jpg'],
    videoDuration: null,
    videoUrl: null,
  },
);

assert.deepEqual(
  pickInstagramSaveApiMedia({
    medias: [
      { type: 'image', url: 'https://cdn.example/1.jpg' },
      { type: 'video', url: 'https://cdn.example/clip.mp4' },
      { type: 'image', url: 'https://cdn.example/2.jpg' },
    ],
    meta: { duration: 8, title: 'album' },
    type: 'album',
  }),
  {
    caption: 'album',
    images: [],
    videoDuration: 8,
    videoUrl: 'https://cdn.example/clip.mp4',
  },
);

assert.deepEqual(pickInstagramSaveApiMedia({ medias: [] }), {
  caption: undefined,
  images: [],
  videoDuration: null,
  videoUrl: null,
});
