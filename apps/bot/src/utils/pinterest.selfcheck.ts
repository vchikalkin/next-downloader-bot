import assert from 'node:assert/strict';
import {
  parsePinterestPinMedia,
  pinterestPinId,
  pinterestRedirectHop,
} from './pinterest';

assert.equal(pinterestPinId('https://www.pinterest.com/pin/189995678016913440/'), '189995678016913440');
assert.equal(
  pinterestPinId('https://ru.pinterest.com/pin/origami--664281013778109217/'),
  '664281013778109217',
);
assert.equal(
  pinterestPinId('https://www.pinterest.com/pin/1084663891475263837/sent/?sfo=1'),
  '1084663891475263837',
);
assert.equal(pinterestPinId('https://pin.it/1IDcxxi'), null);
assert.equal(pinterestPinId('https://www.pinterest.com/nasa/board/'), null);

assert.deepEqual(pinterestRedirectHop('https://api.pinterest.com/url_shortener/1IDcxxi/redirect/', 'https://pin.it/1IDcxxi'), {
  kind: 'short',
  url: 'https://api.pinterest.com/url_shortener/1IDcxxi/redirect/',
});
assert.deepEqual(
  pinterestRedirectHop(
    'https://www.pinterest.com/pin/1084663891475263837/sent/?sfo=1',
    'https://api.pinterest.com/url_shortener/1IDcxxi/redirect/',
  ),
  {
    kind: 'pin',
    url: 'https://www.pinterest.com/pin/1084663891475263837/sent/?sfo=1',
  },
);
assert.equal(pinterestRedirectHop('https://evil.example/pin/1/', 'https://pin.it/1IDcxxi'), null);
assert.equal(
  pinterestRedirectHop('https://www.pinterest.com/nasa/', 'https://pin.it/1IDcxxi'),
  null,
);

const image = parsePinterestPinMedia({
  images: { orig: { url: 'https://i.pinimg.com/originals/a.jpg', width: 800 } },
  title: 'photo pin',
});

assert.equal(image.videoUrl, null);
assert.deepEqual(image.images, ['https://i.pinimg.com/originals/a.jpg']);
assert.equal(image.caption, 'photo pin');

const video = parsePinterestPinMedia({
  title: 'Origami',
  videos: {
    video_list: {
      V_720P: {
        duration: 57_700,
        url: 'https://v1.pinimg.com/videos/mc/720p/a.mp4',
        width: 1080,
      },
      V_HLSV4: {
        duration: 57_700,
        url: 'https://v1.pinimg.com/videos/mc/hls/a.m3u8',
        width: 1080,
      },
    },
  },
});

assert.equal(video.videoUrl, 'https://v1.pinimg.com/videos/mc/720p/a.mp4');
assert.deepEqual(video.videoUrls, ['https://v1.pinimg.com/videos/mc/720p/a.mp4']);
assert.equal(video.durationSeconds, 57.7);
assert.deepEqual(video.images, []);

const story = parsePinterestPinMedia({
  story_pin_data: {
    pages: [
      {
        blocks: [
          {
            video: {
              video_list: {
                V_EXP3: {
                  duration: 14_900,
                  url: 'https://v1.pinimg.com/videos/mc/expMp4/a_t1.mp4',
                  width: 640,
                },
                V_EXP7: {
                  duration: 14_900,
                  url: 'https://v1.pinimg.com/videos/mc/720p/a.mp4',
                  width: 640,
                },
                V_HLSV3_MOBILE: {
                  duration: 14_900,
                  url: 'https://v1.pinimg.com/videos/mc/hls/a.m3u8',
                  width: 640,
                },
              },
            },
          },
        ],
      },
    ],
  },
  title: 'story',
});

assert.equal(story.videoUrl, 'https://v1.pinimg.com/videos/mc/720p/a.mp4');
assert.equal(story.durationSeconds, 14.9);

const carousel = parsePinterestPinMedia({
  carousel_data: {
    carousel_slots: [
      { images: { orig: { url: 'https://i.pinimg.com/originals/1.jpg', width: 1000 } } },
      { images: { '736x': { url: 'https://i.pinimg.com/736x/2.jpg', width: 736 } } },
    ],
  },
  images: { orig: { url: 'https://i.pinimg.com/originals/cover.jpg', width: 1000 } },
});

assert.deepEqual(carousel.images, [
  'https://i.pinimg.com/originals/1.jpg',
  'https://i.pinimg.com/736x/2.jpg',
]);
assert.equal(carousel.videoUrl, null);

const hlsOnly = parsePinterestPinMedia({
  images: { orig: { url: 'https://i.pinimg.com/originals/cover.jpg', width: 800 } },
  videos: {
    video_list: {
      V_HLSV4: { duration: 10_000, url: 'https://v1.pinimg.com/videos/mc/hls/a.m3u8', width: 720 },
    },
  },
});

assert.equal(hlsOnly.videoUrl, null);
assert.deepEqual(hlsOnly.images, []);
