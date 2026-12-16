import { execFile } from 'node:child_process';
import { mkdtemp, open, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Agent } from 'undici';
import { MAX_DOWNLOAD_BYTES } from '@/constants/limits';
import { asNumber, asString, createNet, isRecord } from '../extract';
import { downloadUrlToFile } from '../extract/http';
import { assertMaxVideoDuration } from '../video-duration';

const execFileAsync = promisify(execFile);

const EXTRACT_URL = 'https://gendownload.com/api/extract';
const streamHosts = new Set(['gendownload.com', 'dl.gendownload.com']);
const PREFERRED_HEIGHT = 360;
/** Stream TTFB was 40–63s in smoke tests; shared media agent headersTimeout is 60s. */
const STREAM_TIMEOUT_MS = 120_000;
const ERROR_SNIPPET_CHARS = 180;
const MIN_VIDEO_BYTES = 1024;
const FFPROBE_TIMEOUT_MS = 15_000;

const streamAgent = new Agent({
  bodyTimeout: STREAM_TIMEOUT_MS,
  connectTimeout: 30_000,
  headersTimeout: STREAM_TIMEOUT_MS,
  connect: {
    maxCachedSessions: 0,
  },
});

const extractNet = createNet();

interface GendownloadFormat {
  height: number | null;
  url: string;
}

export function isAllowedGendownloadUrl(value: string): boolean {
  try {
    const parsed = new URL(value);

    return parsed.protocol === 'https:' && streamHosts.has(parsed.hostname);
  } catch {
    return false;
  }
}

function formatHeight(label: string | null): number | null {
  const match = label?.match(/^(\d+)p$/u);

  return match?.[1] ? Number(match[1]) : null;
}

export function pickGendownloadMp4Url(formats: unknown): string | null {
  if (!Array.isArray(formats)) {
    return null;
  }

  const candidates: GendownloadFormat[] = [];

  for (const item of formats) {
    if (!isRecord(item) || asString(item.type) !== 'video' || asString(item.ext) !== 'mp4') {
      continue;
    }

    const url = asString(item.url);

    if (!url || !isAllowedGendownloadUrl(url)) {
      continue;
    }

    candidates.push({ height: formatHeight(asString(item.label)), url });
  }

  if (candidates.length === 0) {
    return null;
  }

  let best = candidates[0];

  for (const candidate of candidates) {
    if (!best || isBetterFormat(candidate, best)) {
      best = candidate;
    }
  }

  return best?.url ?? null;
}

function formatDistance(height: number | null): number {
  return Math.abs((height ?? Number.POSITIVE_INFINITY) - PREFERRED_HEIGHT);
}

function isBetterFormat(candidate: GendownloadFormat, current: GendownloadFormat): boolean {
  const isCandidateOverLimit = (candidate.height ?? Number.POSITIVE_INFINITY) > PREFERRED_HEIGHT;
  const isCurrentOverLimit = (current.height ?? Number.POSITIVE_INFINITY) > PREFERRED_HEIGHT;

  if (isCandidateOverLimit !== isCurrentOverLimit) {
    return !isCandidateOverLimit;
  }

  return formatDistance(candidate.height) < formatDistance(current.height);
}

function snippet(text: string): string {
  const compact = text.replaceAll(/\s+/gu, ' ').trim();

  return compact.length <= ERROR_SNIPPET_CHARS ? compact : `${compact.slice(0, ERROR_SNIPPET_CHARS)}...`;
}

async function extractYoutube(url: string): Promise<{ duration: number | null; streamUrl: string }> {
  const response = await extractNet(EXTRACT_URL, {
    body: JSON.stringify({ url }),
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
    },
    method: 'POST',
  }, 1);
  const raw = await response.text();

  if (!response.ok) {
    throw new Error(`GenDownload extract failed: ${String(response.status)} ${snippet(raw)}`);
  }

  let payload: unknown;

  try {
    payload = JSON.parse(raw);
  } catch {
    throw new Error(`GenDownload extract returned non-JSON: ${snippet(raw)}`);
  }

  if (!isRecord(payload)) {
    throw new Error('GenDownload extract returned an unexpected payload');
  }

  const streamUrl = pickGendownloadMp4Url(payload.formats);

  if (!streamUrl) {
    throw new Error('GenDownload extract returned no allowed MP4 format');
  }

  const duration = asNumber(payload.duration);

  return {
    duration: duration !== null && duration > 0 ? duration : null,
    streamUrl,
  };
}

async function probeDurationSeconds(filePath: string): Promise<number | null> {
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        filePath,
      ],
      { timeout: FFPROBE_TIMEOUT_MS },
    );
    const parsed = Number(stdout.trim());

    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function assertMp4File(filePath: string): Promise<void> {
  const { size } = await stat(filePath);

  if (size < MIN_VIDEO_BYTES) {
    throw new Error(`GenDownload produced empty file (${String(size)} bytes)`);
  }

  if (size > MAX_DOWNLOAD_BYTES) {
    throw new Error(`download failed: exceeds ${String(MAX_DOWNLOAD_BYTES)} bytes`);
  }

  const handle = await open(filePath, 'r');

  try {
    const header = Buffer.alloc(12);

    await handle.read(header, 0, 12, 0);

    if (header.subarray(4, 8).toString('ascii') !== 'ftyp') {
      throw new Error('GenDownload did not return an MP4 file');
    }
  } finally {
    await handle.close();
  }
}

export async function downloadYoutubeViaGendownload(url: string): Promise<string> {
  const { duration, streamUrl } = await extractYoutube(url);

  if (duration !== null) {
    assertMaxVideoDuration(duration);
  }

  const dir = await mkdtemp(join(tmpdir(), 'gendownload-'));
  const filePath = join(dir, 'media.mp4');

  try {
    await downloadUrlToFile(
      streamUrl,
      filePath,
      {
        accept: '*/*',
        referer: 'https://gendownload.com/',
        'user-agent': 'Mozilla/5.0',
      },
      STREAM_TIMEOUT_MS,
      streamAgent,
    );
    await assertMp4File(filePath);

    const resolvedDuration = duration ?? (await probeDurationSeconds(filePath));

    assertMaxVideoDuration(resolvedDuration);

    return filePath;
  } catch (error) {
    await rm(dir, { force: true, recursive: true }).catch(() => undefined);

    if (error instanceof Error && error.message.startsWith('err-')) {
      throw error;
    }

    const message = error instanceof Error ? error.message : String(error);

    throw new Error(`GenDownload stream failed: ${message}`);
  }
}
