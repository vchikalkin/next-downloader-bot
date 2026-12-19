import { copyFile, mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MAX_DOWNLOAD_BYTES } from '@/constants/limits';
import { cookieHeader, cookiesFilePath } from '../cookies';
import { asNumber, asString, isRecord } from '../extract';
import { assertMaxVideoDuration, probeDurationSeconds } from '../video-duration';
import { runYtDlp } from './yt-dlp';

// Adaptive + -S res:360: height<=360 alone keeps 144p on vertical Shorts (height is the long edge).
const YOUTUBE_FORMAT = 'bv*+ba/b[height<=360]/b[width<=360]/18/worst';
const YOUTUBE_FORMAT_SORT = 'res:360';
const INSTAGRAM_FORMAT =
  'b[height<=720][ext=mp4]/b[ext=mp4]/bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720]/b/best';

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

  return videoFile.path;
}

async function copyCookiesForDomain(dir: string, domain: string): Promise<string | undefined> {
  const sourcePath = cookiesFilePath();

  if (!sourcePath || !(await cookieHeader(domain))) {
    return undefined;
  }

  // Copy off :ro mount so yt-dlp's save_cookies on exit cannot fail.
  const targetPath = join(dir, 'cookies.txt');

  try {
    await copyFile(sourcePath, targetPath);

    return targetPath;
  } catch {
    return undefined;
  }
}

function cookieArgs(cookiesPath: string | undefined): string[] {
  return cookiesPath ? ['--cookies', cookiesPath] : [];
}

async function assertUrlDuration(url: string, cookiesPath?: string): Promise<void> {
  const raw = await runYtDlp([
    '--print',
    'duration',
    '--force-ipv4',
    '--no-playlist',
    ...cookieArgs(cookiesPath),
    url,
  ]);
  const duration = Number(raw.trim());

  assertMaxVideoDuration(Number.isFinite(duration) ? duration : null);
}

export async function downloadToFile(url: string, outDir?: string): Promise<string> {
  const dir = outDir ?? (await mkdtemp(join(tmpdir(), 'yt-dlp-')));
  const outputTemplate = join(dir, '%(id)s.%(ext)s');
  const tempCookies = await copyCookiesForDomain(dir, 'youtube.com');

  try {
    await assertUrlDuration(url, tempCookies);

    await runYtDlp([
      '-f',
      YOUTUBE_FORMAT,
      '-S',
      YOUTUBE_FORMAT_SORT,
      '--force-ipv4',
      '--no-playlist',
      '--merge-output-format',
      'mp4',
      '--max-filesize',
      String(MAX_DOWNLOAD_BYTES),
      ...cookieArgs(tempCookies),
      '-o',
      outputTemplate,
      url,
    ]);

    return await findLargestVideoFile(dir);
  } catch (error) {
    await rm(dir, { force: true, recursive: true }).catch(() => undefined);
    throw error;
  }
}

export async function downloadInstagramVideo(url: string): Promise<YtDlpVideoResult> {
  const dir = await mkdtemp(join(tmpdir(), 'yt-dlp-'));
  const outputTemplate = join(dir, '%(id)s.%(ext)s');

  try {
    const tempCookies = await copyCookiesForDomain(dir, 'instagram.com');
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
      String(MAX_DOWNLOAD_BYTES),
      '-f',
      INSTAGRAM_FORMAT,
      '--merge-output-format',
      'mp4',
      '--print-json',
      ...(tempCookies ? ['--cookies', tempCookies] : []),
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
}
