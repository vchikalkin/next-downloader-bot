import { mkdtemp, open, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Agent } from 'undici';
import { MAX_DOWNLOAD_BYTES } from '@/constants/limits';
import { asNumber, asString, browserUserAgent, createNet, isRecord } from '../extract';
import { downloadUrlToFile } from '../extract/http';
import { retry } from '../retry';
import { assertMaxVideoDuration } from '../video-duration';
import { probeDurationSeconds } from '../yt-dlp';

const EXTRACT_URL = 'https://gendownload.com/api/extract';
const streamHosts = new Set(['gendownload.com', 'dl.gendownload.com']);
const PREFERRED_HEIGHT = 720;
/** Stream TTFB was 40–63s in smoke tests; shared media agent headersTimeout is 60s. */
const STREAM_TIMEOUT_MS = 120_000;
const STREAM_ATTEMPTS = 3;
const ERROR_SNIPPET_CHARS = 180;
const MIN_VIDEO_BYTES = 1024;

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

  const first = candidates[0];

  if (!first) {
    return null;
  }

  let best = first;

  for (const candidate of candidates) {
    if (isBetterFormat(candidate, best)) {
      best = candidate;
    }
  }

  return best.url;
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

async function downloadStream(streamUrl: string, filePath: string): Promise<void> {
  await retry(
    () => {
      return downloadUrlToFile(
        streamUrl,
        filePath,
        {
          accept: '*/*',
          referer: 'https://gendownload.com/',
          'user-agent': browserUserAgent(),
        },
        STREAM_TIMEOUT_MS,
        streamAgent,
      );
    },
    {
      retries: STREAM_ATTEMPTS,
      /** Size limit / hard fail — retrying the same URL will not help. */
      retryCondition: (error) => {
        return !(error instanceof Error && error.message.includes('exceeds'));
      },
    },
  );
}

export async function downloadYoutubeViaGendownload(url: string): Promise<string> {
  const { duration, streamUrl } = await extractYoutube(url);

  if (duration !== null) {
    assertMaxVideoDuration(duration);
  }

  const dir = await mkdtemp(join(tmpdir(), 'gendownload-'));
  const filePath = join(dir, 'media.mp4');

  try {
    await downloadStream(streamUrl, filePath);
    await assertMp4File(filePath);
    assertMaxVideoDuration(await probeDurationSeconds(filePath));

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
