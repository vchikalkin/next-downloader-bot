import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { ERR_STREAM } from '@/constants/i18n';
import { withLargeDownloadSlot } from '@/plus/large-download';
import { mediaRoot } from '@/plus/media-dir';
import { currentLimits } from '@/plus/plan-context';
import { asNumber, asString, isRecord } from '../extract';
import { sizeLimitError } from '../product-limit';
import { assertMaxVideoDuration, probeDurationSeconds } from '../video-duration';
import { runYtDlp } from './yt-dlp';

// Adaptive + -S res:360: height<=360 alone keeps 144p on vertical Shorts (height is the long edge).
const YOUTUBE_FORMAT = 'bv*+ba/b[height<=360]/b[width<=360]/18/worst';
const YOUTUBE_FORMAT_SORT = 'res:360';
// res uses the short side, so vertical videos keep 720/1080. height<=N drops them.
const YOUTUBE_PLUS_FORMAT = 'bv*+ba/b';
const YOUTUBE_PLUS_FORMAT_SORT = 'res:1080';
const YOUTUBE_PLUS_SHORTS_FORMAT_SORT = 'res:720';
const INSTAGRAM_FORMAT =
  'b[height<=720][ext=mp4]/b[ext=mp4]/bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720]/b/best';
const INSTAGRAM_PLUS_FORMAT = 'bv*+ba/b/best';

export interface YtDlpVideoResult {
  caption?: string;
  filePath: string;
}

export function parseYtDlpMeta(stdout: string): { caption?: string; duration: number | null } {
  const lines = stdout
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean);

  for (let index = lines.length - 1; index >= 0; index = index - 1) {
    const line = lines[index];

    if (!line?.startsWith('{')) {
      continue;
    }

    try {
      const parsed: unknown = JSON.parse(line);

      if (isRecord(parsed)) {
        return {
          caption: asString(parsed.description) ?? undefined,
          duration: asNumber(parsed.duration),
        };
      }
    } catch {
      // Ignore non-JSON lines emitted by yt-dlp
    }
  }

  return { duration: null };
}

async function findLargestVideoFile(dir: string): Promise<string> {
  const files = await readdir(dir);
  const candidates = await Promise.all(
    files
      .filter((file) => /\.(?:mp4|mkv|webm)$/iu.test(file))
      .map(async (file) => {
        const path = join(dir, file);
        const { size } = await stat(path);

        return { path, size };
      }),
  );

  let videoFile = candidates[0];

  for (const candidate of candidates) {
    if (!videoFile || candidate.size > videoFile.size) {
      videoFile = candidate;
    }
  }

  if (!videoFile) {
    throw new Error('yt-dlp did not produce an output file');
  }

  if (videoFile.size < 1024) {
    throw new Error(`yt-dlp produced empty file (${String(videoFile.size)} bytes)`);
  }

  if (videoFile.size > currentLimits().maxBytes) {
    throw sizeLimitError(currentLimits().maxBytes, videoFile.size);
  }

  return videoFile.path;
}

function isLiveStatus(value: string): boolean {
  const status = value.trim().toLowerCase();

  return ['is_live', 'is_upcoming', 'post_live'].includes(status);
}

export function parseYtDlpProbe(raw: string): {
  duration: number | null;
  isShort: boolean;
  liveStatus: string;
} {
  const [liveStatus = '', durationRaw = '', mediaType = ''] = raw.split(/\r?\n/u);
  const duration = Number(durationRaw.trim());

  return {
    duration: Number.isFinite(duration) ? duration : null,
    isShort: mediaType.trim().toLowerCase() === 'short',
    liveStatus: liveStatus.trim(),
  };
}

async function assertUrlDuration(url: string): Promise<boolean> {
  const raw = await runYtDlp([
    '--print',
    'live_status',
    '--print',
    'duration',
    '--print',
    'media_type',
    '--force-ipv4',
    '--no-playlist',
    url,
  ]);
  const probe = parseYtDlpProbe(raw);

  if (isLiveStatus(probe.liveStatus)) {
    throw new Error(ERR_STREAM);
  }

  assertMaxVideoDuration(probe.duration);

  return probe.isShort;
}

export async function downloadToFile(url: string, outDir?: string): Promise<string> {
  return withLargeDownloadSlot(async () => {
    const dir = outDir ?? (await mkdtemp(join(mediaRoot(), 'yt-dlp-')));
    const outputTemplate = join(dir, '%(id)s.%(ext)s');
    const isPlus = currentLimits().plan === 'plus';

    try {
      const isShort = await assertUrlDuration(url);
      const plusSort = isShort ? YOUTUBE_PLUS_SHORTS_FORMAT_SORT : YOUTUBE_PLUS_FORMAT_SORT;

      await runYtDlp([
        '-f',
        isPlus ? YOUTUBE_PLUS_FORMAT : YOUTUBE_FORMAT,
        '-S',
        isPlus ? plusSort : YOUTUBE_FORMAT_SORT,
        '--force-ipv4',
        '--no-playlist',
        '--merge-output-format',
        'mp4',
        '--max-filesize',
        String(currentLimits().maxBytes),
        '-o',
        outputTemplate,
        url,
      ]);

      return await findLargestVideoFile(dir);
    } catch (error) {
      await rm(dir, { force: true, recursive: true }).catch(() => undefined);
      throw error;
    }
  });
}

export async function downloadInstagramVideo(url: string): Promise<YtDlpVideoResult> {
  return withLargeDownloadSlot(async () => {
    const dir = await mkdtemp(join(mediaRoot(), 'yt-dlp-'));
    const outputTemplate = join(dir, '%(id)s.%(ext)s');
    const isPlus = currentLimits().plan === 'plus';

    try {
      const stdout = await runYtDlp([
        '--no-update',
        '--playlist-items',
        '1',
        '--retries',
        '0',
        '--fragment-retries',
        '0',
        '--extractor-retries',
        '0',
        '--file-access-retries',
        '0',
        '--force-ipv4',
        '--max-filesize',
        String(currentLimits().maxBytes),
        '-f',
        isPlus ? INSTAGRAM_PLUS_FORMAT : INSTAGRAM_FORMAT,
        '--merge-output-format',
        'mp4',
        '--print-json',
        '-o',
        outputTemplate,
        url,
      ]);
      const filePath = await findLargestVideoFile(dir);
      const { caption, duration } = parseYtDlpMeta(stdout);
      const resolvedDuration = duration ?? (await probeDurationSeconds(filePath));

      assertMaxVideoDuration(resolvedDuration);

      return { caption, filePath };
    } catch (error) {
      await rm(dir, { force: true, recursive: true }).catch(() => undefined);
      throw error;
    }
  });
}
