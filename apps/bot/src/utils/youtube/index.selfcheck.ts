import assert from 'node:assert/strict';
import { getYoutubeDownloadUrl } from '.';

async function main() {
  const durationError = new Error('err-video-duration-exceeded');
  let ytdlpCalls = 0;

  await assert.rejects(
    () => {
      return getYoutubeDownloadUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ', {
        gendownload: () => Promise.reject(durationError),
        ytdlp: () => {
          ytdlpCalls = ytdlpCalls + 1;

          return Promise.resolve('/tmp/should-not-run.mp4');
        },
      });
    },
    durationError,
  );
  assert.equal(ytdlpCalls, 0);

  const fallback = await getYoutubeDownloadUrl('https://www.youtube.com/watch?v=jNQXAC9IVRw', {
    gendownload: () => Promise.reject(new Error('GenDownload stream failed: 502')),
    ytdlp: () => {
      ytdlpCalls = ytdlpCalls + 1;

      return Promise.resolve('/tmp/fallback.mp4');
    },
  });

  assert.equal(fallback.filePath, '/tmp/fallback.mp4');
  assert.equal(ytdlpCalls, 1);

  const success = await getYoutubeDownloadUrl('https://www.youtube.com/watch?v=jNQXAC9IVRw', {
    gendownload: () => Promise.resolve('/tmp/gendownload.mp4'),
    ytdlp: () => {
      ytdlpCalls = ytdlpCalls + 1;

      return Promise.resolve('/tmp/should-not-run.mp4');
    },
  });

  assert.equal(success.filePath, '/tmp/gendownload.mp4');
  assert.equal(ytdlpCalls, 1);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
