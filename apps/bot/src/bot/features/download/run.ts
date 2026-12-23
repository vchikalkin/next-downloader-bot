import * as sentry from '@sentry/node';
import {
  DOWNLOADING_STARTED,
  ERR_INVALID_DOWNLOAD_URLS,
  ERR_INVALID_URL,
} from '@/constants/i18n';
import { planFor } from '@/plus/access';
import { withDownloadSlot } from '@/plus/download-slot';
import { withLargeDownloadSlot } from '@/plus/large-download';
import { currentLimits, runWithPlan } from '@/plus/plan-context';
import type { Context } from '../../context';
import {
  type ActionIndicator,
  createMessageDeleter,
  deleteMessages,
  replyDownloadError,
  replyParams,
  withActionIndicator,
} from './chat';
import type { DownloadableLink } from './extract';
import { type AttributionCaption, replyCaptionAndCache, replyFromCache, sendMedia } from './media';
import {
  detectPlatform,
  fetchDownload,
  hasDownloadableMedia,
  type Platform,
} from './platform';

export interface DownloadLinkOptions {
  attributionCaption?: AttributionCaption;
  plusUserId?: number;
  /** After successful media send, delete these (link / mention). Implies no reply on media. */
  replaceMessageIds?: number[];
  replyToMessageId?: number;
  showStatus: boolean;
  withCaption: boolean;
}

function trackDownload(
  platform: Platform,
  outcome: 'cache' | 'error' | 'success',
  chatType: string,
  fetchMs?: number,
) {
  sentry.metrics.count('bot.download', 1, {
    attributes: { chat_type: chatType, outcome, platform },
  });

  if (fetchMs !== undefined) {
    sentry.metrics.distribution('bot.download.duration', fetchMs, {
      attributes: { platform },
      unit: 'millisecond',
    });
  }
}

export async function downloadLink(
  context: Context,
  link: DownloadableLink,
  opts: DownloadLinkOptions,
) {
  const { url } = link;
  const isReplacing = Boolean(opts.replaceMessageIds?.length);
  const mediaReplyTo = isReplacing ? undefined : opts.replyToMessageId;
  const errorReplyTo = opts.replyToMessageId;
  const platform = detectPlatform(url);

  if (!platform) {
    await replyDownloadError(context, new Error(ERR_INVALID_URL), errorReplyTo);

    return;
  }

  const chatType = context.chat?.type ?? 'unknown';

  sentry.setTag('platform', platform);

  return withActionIndicator(context, async (indicator) => {
    let plan: 'free' | 'plus';

    try {
      plan = await planFor(opts.plusUserId ?? context.from?.id);
    } catch (error) {
      await replyDownloadError(context, error, errorReplyTo);

      return;
    }

    return runWithPlan(plan, () => {
      return downloadWithPlan(
        context,
        link,
        opts,
        platform,
        chatType,
        mediaReplyTo,
        errorReplyTo,
        indicator,
      );
    });
  });
}

async function downloadWithPlan(
  context: Context,
  link: DownloadableLink,
  opts: DownloadLinkOptions,
  platform: Platform,
  chatType: string,
  mediaReplyTo: number | undefined,
  errorReplyTo: number | undefined,
  indicator: ActionIndicator,
) {
  const { url } = link;

  if (
    await replyFromCache(context, url, {
      attributionCaption: opts.attributionCaption,
      replyToMessageId: mediaReplyTo,
      setAction: indicator.setAction,
      withCaption: opts.withCaption,
    })
  ) {
    trackDownload(platform, 'cache', chatType);
    await deleteMessages(context, opts.replaceMessageIds ?? []);

    return;
  }

  let dismissStatus: (() => Promise<void>) | undefined;

  if (opts.showStatus) {
    const statusMessage = await context.reply(context.t(DOWNLOADING_STARTED), {
      reply_parameters: replyParams(errorReplyTo),
    });

    dismissStatus = createMessageDeleter(context, statusMessage.message_id);
  }

  const runDownload = async () => {
    let result;
    const fetchStarted = performance.now();

    try {
      result = await fetchDownload(url, platform);
    } catch (error: unknown) {
      await dismissStatus?.();
      trackDownload(platform, 'error', chatType, performance.now() - fetchStarted);
      await replyDownloadError(context, error, errorReplyTo);

      return;
    }

    const fetchMs = performance.now() - fetchStarted;

    if (!hasDownloadableMedia(result)) {
      await dismissStatus?.();
      trackDownload(platform, 'error', chatType, fetchMs);
      await replyDownloadError(context, new Error(ERR_INVALID_DOWNLOAD_URLS), errorReplyTo);

      return;
    }

    try {
      const contentMessageId = await sendMedia(context, url, result, {
        attributionCaption: opts.attributionCaption,
        replyToMessageId: mediaReplyTo,
        setAction: indicator.setAction,
      });

      await replyCaptionAndCache(context, result.caption, url, {
        contentMessageId,
        withCaption: opts.withCaption,
      });
      await deleteMessages(context, opts.replaceMessageIds ?? []);
      trackDownload(platform, 'success', chatType, fetchMs);
    } catch (error: unknown) {
      trackDownload(platform, 'error', chatType, fetchMs);
      throw error;
    } finally {
      await dismissStatus?.();
    }
  };

  // Plus waiters must not take a download slot, or eight queued Plus jobs freeze free downloads.
  if (currentLimits().plan === 'plus') {
    await withLargeDownloadSlot(() => withDownloadSlot(runDownload));

    return;
  }

  await withDownloadSlot(runDownload);
}
