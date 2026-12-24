import { rm, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GrammyError, InputFile } from 'grammy';
import { cluster } from 'radashi';
import { code, expandableBlockquote, fmt } from '@grammyjs/parse-mode';
import type { MessageEntity } from '@grammyjs/types';
import { env } from '@/config/env';
import { TTL_URLS } from '@/config/redis';
import { MAX_DOWNLOAD_BYTES } from '@/constants/limits';
import { readCacheRaw, withUserCacheTimeout } from '@/plus/user-cache';
import { browserUserAgent } from '@/utils/extract';
import { mediaFetch, readResponseBuffer } from '@/utils/extract/http';
import { assertPublicHttpUrl } from '@/utils/extract/public-url';
import { redis } from '@/utils/redis';
import { removeHashtags } from '@/utils/text';
import type { Context } from '../../context';
import { mediaCacheKeys } from './cache-keys';
import { type DownloadChatAction, replyParams } from './chat';
import { parseCachedPhotoIds, shouldSendPhotoAlbum } from './photo-cache';
import type { DownloadResult } from './platform';

async function mediaCacheGet(key: string): Promise<string | null> {
  const raw = await withUserCacheTimeout(
    readCacheRaw(() => redis.get(key)),
    undefined,
  );

  return raw ?? null;
}

async function mediaCacheSet(key: string, value: string): Promise<void> {
  try {
    await withUserCacheTimeout(redis.set(key, value, 'EX', TTL_URLS).then(() => true), false);
  } catch {
    // Cache is optional. Delivery must continue if Redis is down.
  }
}

async function mediaCacheDel(...keys: string[]): Promise<void> {
  try {
    await withUserCacheTimeout(redis.del(...keys).then(() => true), false);
  } catch {
    // Stale keys expire by TTL.
  }
}

export interface AttributionCaption {
  caption: string;
  caption_entities?: MessageEntity[];
}

export interface SendMediaOptions {
  attributionCaption?: AttributionCaption;
  replyToMessageId?: number;
  setAction?: (action: DownloadChatAction) => void;
}

export { mediaCacheKeys } from './cache-keys';

interface CaptionCacheKeys {
  caption: string;
}

async function replyCachedCaption(
  context: Context,
  keys: CaptionCacheKeys,
  withCaption: boolean,
  contentMessageId: number | undefined,
) {
  if (!withCaption) {
    return;
  }

  const cachedCaption = await mediaCacheGet(keys.caption);

  if (cachedCaption) {
    await replyFormattedCaption(context, cachedCaption, contentMessageId);
  }
}

function isStaleFileIdError(error: unknown): boolean {
  return (
    error instanceof GrammyError &&
    error.error_code === 400 &&
    /wrong (?:remote )?file identifi/iu.test(error.description)
  );
}

interface InlineInterface { contentMessageId?: number; withCaption: boolean }
export async function replyCaptionAndCache(
  context: Context,
  caption: string | undefined,
  url: string,
  opts: InlineInterface,
) {
  if (!caption) {
    return;
  }

  const { caption: captionKey } = mediaCacheKeys(url);

  await mediaCacheSet(captionKey, caption);

  if (opts.withCaption) {
    await replyFormattedCaption(context, caption, opts.contentMessageId);
  }
}

interface InlineInterface2 { withCaption: boolean }
export async function replyFromCache(
  context: Context,
  url: string,
  opts: SendMediaOptions & InlineInterface2,
): Promise<boolean> {
  const keys = mediaCacheKeys(url);
  const cachedVideoId = await mediaCacheGet(keys.video);

  if (cachedVideoId) {
    try {
      opts.setAction?.('upload_video');
      const cachedMessage = await context.replyWithVideo(cachedVideoId, {
        ...opts.attributionCaption,
        reply_parameters: replyParams(opts.replyToMessageId),
      });

      await replyCachedCaption(context, keys, opts.withCaption, cachedMessage.message_id);

      return true;
    } catch (error) {
      if (!isStaleFileIdError(error)) {
        throw error;
      }

      await mediaCacheDel(keys.video, keys.caption);
      opts.setAction?.('typing');

      return false;
    }
  }

  const cachedPhotoIds = parseCachedPhotoIds(await mediaCacheGet(keys.photos));

  if (!cachedPhotoIds) {
    return false;
  }

  try {
    const contentMessageId = await sendCachedPhotos(context, cachedPhotoIds, opts);

    await replyCachedCaption(context, keys, opts.withCaption, contentMessageId);

    return true;
  } catch (error) {
    if (!isStaleFileIdError(error)) {
      throw error;
    }

    await mediaCacheDel(keys.photos, keys.caption);
    opts.setAction?.('typing');

    return false;
  }
}

export async function sendMedia(
  context: Context,
  url: string,
  result: DownloadResult,
  opts: SendMediaOptions = {},
): Promise<number | undefined> {
  try {
    const imageCaption = result.videoFilePath ? undefined : opts.attributionCaption;
    const afterImages = await sendImages(context, url, result.imagesUrls ?? [], {
      attributionCaption: imageCaption,
      replyToMessageId: opts.replyToMessageId,
      setAction: opts.setAction,
    });

    return await sendVideoAndCache(context, {
      attributionCaption: opts.attributionCaption,
      existingContentMessageId: afterImages,
      replyToMessageId: opts.replyToMessageId,
      setAction: opts.setAction,
      url,
      videoFilePath: result.videoFilePath,
    });
  } finally {
    if (result.videoFilePath) {
      await cleanupTempFile(result.videoFilePath);
    }
  }
}

async function cleanupTempFile(filePath: string) {
  try {
    await rm(dirname(filePath), { force: true, recursive: true });
  } catch {
    // Ignore cleanup errors
  }
}

function formatCaption(caption: string) {
  const cleanCaption = removeHashtags(caption);

  return fmt`${expandableBlockquote} ${code} ${cleanCaption} ${code} ${expandableBlockquote}`;
}

async function replyFormattedCaption(context: Context, caption: string, replyToMessageId?: number) {
  const { entities, text } = formatCaption(caption);

  if (!text.trim()) {
    return;
  }

  await context.reply(text, {
    entities,
    reply_parameters: replyParams(replyToMessageId),
  });
}

/**
 * Telegram often cannot fetch signed CDN links itself (WEBPAGE_CURL_FAILED),
 * so download the image here and upload it. Fall back to the URL on failure.
 */
async function photoInput(url: string): Promise<InputFile | string> {
  try {
    const response = await mediaFetch(url, {
      headers: { 'user-agent': browserUserAgent() },
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      return url;
    }

    return new InputFile(await readResponseBuffer(response), 'photo.jpg');
  } catch {
    await assertPublicHttpUrl(url);

    return url;
  }
}

interface PhotoSizeLike {
  file_id: string;
}

interface PhotoMessageLike {
  photo?: PhotoSizeLike[];
}

function photoFileId(message: PhotoMessageLike): string | undefined {
  return message.photo?.at(-1)?.file_id;
}

async function sendPhotoGroup(
  context: Context,
  media: (InputFile | string)[],
  opts: SendMediaOptions,
  withAttribution: boolean,
) {
  return context.replyWithMediaGroup(
    media.map((input, index) => {
      return {
        media: input,
        type: 'photo' as const,
        ...(withAttribution && index === 0 && opts.attributionCaption ? opts.attributionCaption : {}),
      };
    }),
    { reply_parameters: replyParams(opts.replyToMessageId) },
  );
}

async function sendPhotos(
  context: Context,
  media: (InputFile | string)[],
  opts: SendMediaOptions,
  withAttribution: boolean,
) {
  const only = media[0];

  if (!shouldSendPhotoAlbum(media.length) && only !== undefined) {
    const message = await context.replyWithPhoto(only, {
      ...(withAttribution && opts.attributionCaption ? opts.attributionCaption : {}),
      reply_parameters: replyParams(opts.replyToMessageId),
    });

    return [message];
  }

  return sendPhotoGroup(context, media, opts, withAttribution);
}

async function sendCachedPhotos(context: Context, photoIds: string[], opts: SendMediaOptions) {
  opts.setAction?.('upload_photo');
  let contentMessageId: number | undefined;

  for (const [chunkIndex, chunk] of cluster(photoIds, 10).entries()) {
    const imageMessages = await sendPhotos(context, chunk, opts, chunkIndex === 0);

    contentMessageId = contentMessageId ?? imageMessages.at(0)?.message_id;
  }

  return contentMessageId;
}

async function sendImages(
  context: Context,
  url: string,
  imagesUrls: string[],
  opts: SendMediaOptions,
) {
  if (imagesUrls.length === 0) {
    return undefined;
  }

  opts.setAction?.('upload_photo');
  let contentMessageId: number | undefined;
  const photoIds: string[] = [];

  for (const [chunkIndex, chunk] of cluster(imagesUrls, 10).entries()) {
    const inputs = await Promise.all(chunk.map(photoInput));
    const imageMessages = await sendPhotos(context, inputs, opts, chunkIndex === 0);

    contentMessageId = contentMessageId ?? imageMessages.at(0)?.message_id;

    for (const message of imageMessages) {
      const fileId = photoFileId(message);

      if (fileId) {
        photoIds.push(fileId);
      }
    }
  }

  if (photoIds.length === imagesUrls.length) {
    await mediaCacheSet(mediaCacheKeys(url).photos, JSON.stringify(photoIds));
  }

  return contentMessageId;
}

interface SendVideoOptions extends SendMediaOptions {
  existingContentMessageId?: number;
  url: string;
  videoFilePath?: string;
}

async function sendVideoAndCache(context: Context, opts: SendVideoOptions) {
  const { attributionCaption, existingContentMessageId, replyToMessageId, url, videoFilePath } =
    opts;

  if (!videoFilePath) {
    return existingContentMessageId;
  }

  opts.setAction?.('upload_video');
  const { size } = await stat(videoFilePath);
  const videoInput =
    size > MAX_DOWNLOAD_BYTES && env.TELEGRAM_LOCAL
      ? pathToFileURL(videoFilePath).href
      : new InputFile(videoFilePath);
  const { video, ...videoMessage } = await context.replyWithVideo(videoInput, {
    ...attributionCaption,
    reply_parameters: replyParams(replyToMessageId),
  });

  await mediaCacheSet(mediaCacheKeys(url).video, video.file_id);

  return videoMessage.message_id;
}
