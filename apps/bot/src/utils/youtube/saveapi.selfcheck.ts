import assert from 'node:assert/strict';
import { mkdtemp, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ERR_VIDEO_DURATION_EXCEEDED } from '@/constants/i18n';
import { assertUnknownDuration, isSaveApiShort, pickYoutubeQuality } from './saveapi';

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
assert.equal(pickYoutubeQuality([], max, true), '1080p');
assert.equal(
  pickYoutubeQuality(
    [
      { fileSize: 20_000_000, quality: '720p' },
      { fileSize: 40_000_000, quality: '1080p' },
      { fileSize: 90_000_000, quality: '1440p' },
    ],
    500 * 1024 * 1024,
    true,
  ),
  '1080p',
);
assert.equal(
  pickYoutubeQuality(
    [
      { fileSize: 40_000_000, quality: '720p' },
      { fileSize: 600_000_000, quality: '1080p' },
    ],
    500 * 1024 * 1024,
    true,
  ),
  '720p',
);
assert.equal(pickYoutubeQuality([], max, true, true), '720p');
assert.equal(
  pickYoutubeQuality(
    [
      { fileSize: 12_000_000, quality: '720p' },
      { fileSize: 20_000_000, quality: '1080p' },
    ],
    500 * 1024 * 1024,
    true,
    true,
  ),
  '720p',
);
assert.equal(
  pickYoutubeQuality(
    [{ fileSize: 20_000_000, quality: '1080p' }],
    500 * 1024 * 1024,
    true,
    true,
  ),
  '1080p',
);
assert.equal(
  pickYoutubeQuality(
    [
      { fileSize: 3_000_000, quality: '480p' },
      { fileSize: 12_000_000, quality: '720p' },
      { fileSize: 20_000_000, quality: '1080p' },
    ],
    max,
    false,
    true,
  ),
  '480p',
);
assert.equal(isSaveApiShort({ is_short: true }, 'https://youtu.be/dQw4w9wgGcQ'), true);
assert.equal(
  isSaveApiShort({ is_short: false }, 'https://www.youtube.com/shorts/-CvYxPshV9s'),
  false,
);
assert.equal(
  isSaveApiShort({}, 'https://www.youtube.com/shorts/-CvYxPshV9s'),
  true,
);
assert.equal(isSaveApiShort({}, 'https://youtu.be/-CvYxPshV9s'), false);

assert.throws(
  () => {
    return pickYoutubeQuality(
      [
        { fileSize: 80_000_000, quality: '480p' },
        { fileSize: 90_000_000, quality: '720p' },
      ],
      max,
    );
  },
  (error: unknown) => {
    return (
      error instanceof Error &&
      error.message.includes('exceeds') &&
      'fileBytes' in error &&
      error.fileBytes === 80_000_000
    );
  },
);

async function tempVideo(): Promise<{ dir: string; filePath: string }> {
  const dir = await mkdtemp(join(tmpdir(), 'yt-saveapi-'));
  const filePath = join(dir, 'media.mp4');

  await writeFile(filePath, 'video');

  return { dir, filePath };
}

const failedProbe = await tempVideo();

await assert.rejects(
  () => 
    assertUnknownDuration(failedProbe.filePath, null, () => Promise.resolve(null))
  ,
  (error: unknown) => { return error instanceof Error && error.message === ERR_VIDEO_DURATION_EXCEEDED },
);
await assert.rejects(() => stat(failedProbe.dir), /ENOENT/u);

const okProbe = await tempVideo();

await assertUnknownDuration(okProbe.filePath, null, () => Promise.resolve(12));
const okStat = await stat(okProbe.filePath);

assert.equal(okStat.isFile(), true);

const known = await tempVideo();

await assertUnknownDuration(known.filePath, 20, () => Promise.reject(new Error('probe should not run')));
const knownStat = await stat(known.filePath);

assert.equal(knownStat.isFile(), true);

