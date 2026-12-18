import assert from 'node:assert/strict';
import { pickYoutubeQuality } from './saveapi';

const max = 50 * 1024 * 1024;

assert.equal(
  pickYoutubeQuality(
    [
      { fileSize: 2_000_000, quality: '360p' },
      { fileSize: 3_000_000, quality: '480p' },
      { fileSize: 11_000_000, quality: '720p' },
      { fileSize: 19_000_000, quality: '1080p' },
    ],
    max,
  ),
  '480p',
);

assert.equal(
  pickYoutubeQuality(
    [
      { fileSize: 3_000_000, quality: '360p' },
      { fileSize: 60_000_000, quality: '480p' },
      { fileSize: 80_000_000, quality: '720p' },
    ],
    max,
  ),
  '360p',
);

assert.equal(
  pickYoutubeQuality([{ fileSize: 11_000_000, quality: '720p' }], max),
  '720p',
);

assert.equal(
  pickYoutubeQuality([{ fileSize: 20_000_000, quality: '1080p' }], max),
  '1080p',
);

assert.equal(
  pickYoutubeQuality(
    [
      { fileSize: 4_000_000, quality: '240p' },
      { fileSize: 11_000_000, quality: '720p' },
    ],
    max,
  ),
  '240p',
);

assert.equal(pickYoutubeQuality([], max), '480p');

assert.throws(() => {
  return pickYoutubeQuality(
    [
      { fileSize: 80_000_000, quality: '480p' },
      { fileSize: 90_000_000, quality: '720p' },
    ],
    max,
  );
}, /exceeds/u);
