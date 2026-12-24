import { rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import * as sentry from '@sentry/node';
import { ERR_INVALID_PINTEREST_RESPONSE } from '@/constants/i18n';
import { currentLimits } from '@/plus/plan-context';
import {
  asNumber,
  asString,
  asUrl,
  browserUserAgent,
  createNet,
  downloadFirstFitting,
  isRecord,
  navigationHeaders,
  type Net,
} from './extract';
import { logger } from './logger';
import {
  downloadPinterestViaSaveApi,
  shouldFallbackPinterestToSaveApi,
} from './pinterest-saveapi';
import { isProductLimitError } from './product-limit';
import { saveApiKey } from './saveapi';
import { assertMaxVideoDuration, probeDurationSeconds } from './video-duration';

const PREFERRED_WIDTH = 720;

function preferredWidth(): number | null {
  return currentLimits().plan === 'plus' ? null : PREFERRED_WIDTH;
}
const PINTEREST_ATTEMPTS = 1;
const PINTEREST_HOPS = 5;
const pinIdRe = /\/pin\/(?:[^/]+--)?(\d+)/u;

type Json = Record<string, unknown>;

export interface PinterestDownloadResult {
  caption?: string;
  filePath?: string;
  images: string[];
}

export interface PinterestPinMedia {
  caption?: string;
  durationSeconds: number | null;
  images: string[];
  videoUrl: string | null;
  videoUrls: string[];
}

interface VideoCandidate {
  durationSeconds: number | null;
  url: string;
  width: number | null;
}

function pinterestHostname(hostname: string): string {
  return hostname.replace(/^www\./u, '').toLowerCase();
}

function isPinterestHost(hostname: string): boolean {
  const host = pinterestHostname(hostname);

  return host === 'pin.it' || /(?:^|\.)pinterest\.[a-z.]+$/u.test(host);
}

export function pinterestPinId(url: string): string | null {
  try {
    const parsed = asUrl(url);

    if (!isPinterestHost(parsed.hostname) || pinterestHostname(parsed.hostname) === 'pin.it') {
      return null;
    }

    return parsed.pathname.match(pinIdRe)?.[1] ?? null;
  } catch {
    return null;
  }
}

function isPinItUrl(url: string): boolean {
  try {
    return pinterestHostname(asUrl(url).hostname) === 'pin.it';
  } catch {
    return false;
  }
}

/** Keep pin.it hops on Pinterest hosts. Stop when the pin id is in the path. */
export function pinterestRedirectHop(
  location: string,
  base: string,
): { kind: 'pin' | 'short'; url: string } | null {
  let next: URL;

  try {
    next = new URL(location, base);
  } catch {
    return null;
  }

  if (next.protocol !== 'http:' && next.protocol !== 'https:') {
    return null;
  }

  if (!isPinterestHost(next.hostname)) {
    return null;
  }

  if (pinterestPinId(next.href)) {
    return { kind: 'pin', url: next.href };
  }

  const host = pinterestHostname(next.hostname);

  if (host === 'pin.it' || host === 'api.pinterest.com') {
    return { kind: 'short', url: next.href };
  }

  return null;
}

function bestImageUrl(images: unknown): string | null {
  if (!isRecord(images)) {
    return null;
  }

  const orig = isRecord(images.orig) ? asString(images.orig.url) : null;

  if (orig) {
    return orig;
  }

  let bestUrl: string | null = null;
  let bestWidth = -1;

  for (const value of Object.values(images)) {
    if (!isRecord(value)) {
      continue;
    }

    const url = asString(value.url);
    const width = asNumber(value.width) ?? 0;

    if (url && width >= bestWidth) {
      bestUrl = url;
      bestWidth = width;
    }
  }

  return bestUrl;
}

function durationSecondsFromMs(value: unknown): number | null {
  const durationMs = asNumber(value);

  if (durationMs === null || durationMs <= 0) {
    return null;
  }

  return durationMs / 1000;
}

function collectVideoList(list: unknown, into: VideoCandidate[]): void {
  if (!isRecord(list)) {
    return;
  }

  for (const value of Object.values(list)) {
    if (!isRecord(value)) {
      continue;
    }

    const url = asString(value.url);

    if (!url || url.includes('.m3u8')) {
      continue;
    }

    into.push({
      durationSeconds: durationSecondsFromMs(value.duration),
      url,
      width: asNumber(value.width),
    });
  }
}

function pickVideo(candidates: VideoCandidate[]): VideoCandidate | null {
  if (candidates.length === 0) {
    return null;
  }

  const full = candidates.filter((candidate) => !/_t\d+\.mp4(?:$|\?)/iu.test(candidate.url));
  const pool = full.length > 0 ? full : candidates;
  let best = pool[0] ?? null;

  for (const candidate of pool) {
    if (candidate.width === null || candidate.width <= 0) {
      continue;
    }

    const bestWidth = best?.width ?? null;

    const target = preferredWidth();

    if (target === null) {
      if (bestWidth === null || bestWidth <= 0 || candidate.width > bestWidth) {
        best = candidate;
      }

      continue;
    }

    if (
      bestWidth === null ||
      bestWidth <= 0 ||
      Math.abs(candidate.width - target) < Math.abs(bestWidth - target)
    ) {
      best = candidate;
    }
  }

  return best;
}

function rankedVideoUrls(candidates: VideoCandidate[]): string[] {
  const picked = pickVideo(candidates);

  if (!picked) {
    return [];
  }

  if (currentLimits().plan !== 'plus') {
    return [picked.url];
  }

  const full = candidates.filter((candidate) => !/_t\d+\.mp4(?:$|\?)/iu.test(candidate.url));
  const pool = full.length > 0 ? full : candidates;
  const ranked: VideoCandidate[] = [];

  for (const candidate of pool) {
    const width = candidate.width ?? 0;
    const index = ranked.findIndex((current) => (current.width ?? 0) < width);

    if (index === -1) {
      ranked.push(candidate);
    } else {
      ranked.splice(index, 0, candidate);
    }
  }

  const urls: string[] = [];

  for (const candidate of ranked) {
    if (!urls.includes(candidate.url)) {
      urls.push(candidate.url);
    }
  }

  return urls;
}

function storyBlocks(data: Json): Json[] {
  const story = isRecord(data.story_pin_data) ? data.story_pin_data : null;
  const pages = story && Array.isArray(story.pages) ? story.pages : [];
  const blocks: Json[] = [];

  for (const page of pages) {
    if (!isRecord(page) || !Array.isArray(page.blocks)) {
      continue;
    }

    for (const block of page.blocks) {
      if (isRecord(block)) {
        blocks.push(block);
      }
    }
  }

  return blocks;
}

function storyImageUrl(block: Json): string | null {
  if (!isRecord(block.image)) {
    return null;
  }

  const images = isRecord(block.image.images) ? block.image.images : null;

  if (!images) {
    return null;
  }

  const originals = isRecord(images.originals) ? asString(images.originals.url) : null;

  return originals ?? bestImageUrl(images);
}

function pinCaption(data: Json): string | undefined {
  return (
    asString(data.title) ??
    asString(data.grid_title) ??
    asString(data.description) ??
    asString(data.closeup_unified_description) ??
    undefined
  );
}

export function parsePinterestPinMedia(data: Json): PinterestPinMedia {
  const videos: VideoCandidate[] = [];

  if (isRecord(data.videos)) {
    collectVideoList(data.videos.video_list, videos);
  }

  const blocks = storyBlocks(data);

  for (const block of blocks) {
    if (isRecord(block.video)) {
      collectVideoList(block.video.video_list, videos);
    }
  }

  const picked = pickVideo(videos);

  if (picked) {
    return {
      caption: pinCaption(data),
      durationSeconds: picked.durationSeconds,
      images: [],
      videoUrl: picked.url,
      videoUrls: rankedVideoUrls(videos),
    };
  }

  // HLS-only video: fail here so SaveAPI can return an MP4. Do not send the cover as a photo.
  if (videos.length === 0 && (isRecord(data.videos) || blocks.some((block) => isRecord(block.video)))) {
    return {
      caption: pinCaption(data),
      durationSeconds: null,
      images: [],
      videoUrl: null,
      videoUrls: [],
    };
  }

  const images: string[] = [];
  const carousel = isRecord(data.carousel_data) ? data.carousel_data : null;
  const slots = carousel && Array.isArray(carousel.carousel_slots) ? carousel.carousel_slots : [];

  for (const slot of slots) {
    if (!isRecord(slot)) {
      continue;
    }

    const url = bestImageUrl(slot.images) ?? bestImageUrl(slot.images_orig);

    if (url) {
      images.push(url);
    }
  }

  if (images.length === 0) {
    for (const block of blocks) {
      const url = storyImageUrl(block);

      if (url) {
        images.push(url);
      }
    }
  }

  if (images.length === 0) {
    const orig = bestImageUrl(data.images);

    if (orig) {
      images.push(orig);
    }
  }

  return {
    caption: pinCaption(data),
    durationSeconds: null,
    images,
    videoUrl: null,
    videoUrls: [],
  };
}

function pinResourceUrl(pinId: string): string {
  const data = JSON.stringify({
    options: { field_set_key: 'unauth_react_main_pin', id: pinId },
  });

  return `https://www.pinterest.com/resource/PinResource/get/?data=${encodeURIComponent(data)}`;
}

async function resolvePinterestPinUrl(net: Net, url: string): Promise<string> {
  if (pinterestPinId(url)) {
    return url;
  }

  if (!isPinItUrl(url)) {
    throw new Error(ERR_INVALID_PINTEREST_RESPONSE);
  }

  let current = url;

  for (let hop = 0; hop < PINTEREST_HOPS; hop = hop + 1) {
    const response = await net(current, { headers: navigationHeaders(), redirect: 'manual' }, 1);
    const location = response.headers.get('location');

    await response.body?.cancel();

    if (!location) {
      throw new Error(ERR_INVALID_PINTEREST_RESPONSE);
    }

    const next = pinterestRedirectHop(location, current);

    if (!next) {
      throw new Error(ERR_INVALID_PINTEREST_RESPONSE);
    }

    if (next.kind === 'pin') {
      return next.url;
    }

    current = next.url;
  }

  throw new Error(ERR_INVALID_PINTEREST_RESPONSE);
}

async function fetchPinData(net: Net, pinId: string): Promise<Json> {
  const response = await net(
    pinResourceUrl(pinId),
    {
      headers: {
        accept: 'application/json, text/javascript, */*; q=0.01',
        'user-agent': browserUserAgent(),
        'x-pinterest-pws-handler': 'www/[username].js',
      },
    },
    PINTEREST_ATTEMPTS,
  );

  if (!response.ok) {
    throw new Error(ERR_INVALID_PINTEREST_RESPONSE);
  }

  const payload: unknown = await response.json().catch(() => null);
  const data =
    isRecord(payload) && isRecord(payload.resource_response) ? payload.resource_response.data : null;

  if (!isRecord(data)) {
    throw new Error(ERR_INVALID_PINTEREST_RESPONSE);
  }

  return data;
}

async function downloadPinterestPin(url: string): Promise<PinterestDownloadResult> {
  const net = createNet();
  const pinUrl = await resolvePinterestPinUrl(net, url);
  const pinId = pinterestPinId(pinUrl);

  if (!pinId) {
    throw new Error(ERR_INVALID_PINTEREST_RESPONSE);
  }

  const media = parsePinterestPinMedia(await fetchPinData(net, pinId));

  if (media.videoUrl) {
    if (media.durationSeconds !== null) {
      assertMaxVideoDuration(media.durationSeconds);
    }

    const filePath = await downloadFirstFitting(
      media.videoUrls,
      { 'user-agent': browserUserAgent() },
      'mp4',
      PINTEREST_ATTEMPTS,
    );

    if (media.durationSeconds === null) {
      try {
        assertMaxVideoDuration(await probeDurationSeconds(filePath));
      } catch (error) {
        await rm(dirname(filePath), { force: true, recursive: true }).catch(() => undefined);
        throw error;
      }
    }

    return { caption: media.caption, filePath, images: [] };
  }

  if (media.images.length === 0) {
    throw new Error(ERR_INVALID_PINTEREST_RESPONSE);
  }

  return { caption: media.caption, images: media.images };
}


export async function getPinterestDownloadUrl(url: string): Promise<PinterestDownloadResult> {
  try {
    return await downloadPinterestPin(url);
  } catch (error) {
    // Duration is a product limit. SaveAPI runs only after PinResource failed.
    if (!shouldFallbackPinterestToSaveApi(error, Boolean(saveApiKey()))) {
      throw error;
    }

    logger.warn(
      { error: error instanceof Error ? error.message : String(error), url },
      'Pinterest download failed, trying SaveAPI',
    );
    sentry.captureException(error);

    try {
      return await downloadPinterestViaSaveApi(url);
    } catch (saveApiError) {
      if (isProductLimitError(saveApiError)) {
        throw saveApiError;
      }

      sentry.captureException(saveApiError);
      throw error;
    }
  }
}
