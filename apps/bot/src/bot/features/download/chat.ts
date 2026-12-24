import * as sentry from '@sentry/node';
import {
  ERR_FILE_TOO_BIG,
  ERR_GENERIC,
  ERR_PLUS_IN_PRIVATE,
  ERR_VIDEO_DURATION_EXCEEDED,
  PLUS_BUTTON,
  PLUS_SIZE_BUTTON,
} from '@/constants/i18n';
import { sentryError } from '@/plus/db';
import { currentLimits } from '@/plus/plan-context';
import { plusUnlocksSize, sizeLimitReplyKey } from '@/utils/product-limit';
import { durationReplyKey, plusUnlocksDuration } from '@/utils/video-duration';
import type { Context } from '../../context';
import { isExpectedTelegramChatError } from '../../helpers/telegram-errors';

export function replyParams(messageId?: number) {
  if (!messageId) {
    return undefined;
  }

  return { message_id: messageId };
}

export function createMessageDeleter(context: Context, messageId: number) {
  return async () => {
    await deleteMessages(context, [messageId]);
  };
}

export async function deleteMessages(context: Context, messageIds: number[]) {
  if (!context.chatId || messageIds.length === 0) {
    return;
  }

  for (const messageId of messageIds) {
    try {
      await context.api.deleteMessage(context.chatId, messageId);
    } catch {
      // Ignore if we can't delete
    }
  }
}

const deleteRightsTtlMs = 5 * 60 * 1000;
const deleteRightsCache = new Map<number, { canDelete: boolean; expiresAt: number }>();

export async function canBotDeleteMessages(context: Context): Promise<boolean> {
  if (!context.chatId) {
    return false;
  }

  const cached = deleteRightsCache.get(context.chatId);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.canDelete;
  }

  try {
    const me = await context.api.getChatMember(context.chatId, context.me.id);
    const canDelete =
      me.status === 'creator' || (me.status === 'administrator' && me.can_delete_messages);

    deleteRightsCache.set(context.chatId, {
      canDelete,
      expiresAt: Date.now() + deleteRightsTtlMs,
    });

    return canDelete;
  } catch {
    return false;
  }
}

function errorKey(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);

  if (message.startsWith('err-')) {
    return message;
  }

  if (message.includes('exceeds') || message.includes('max-filesize')) {
    return ERR_FILE_TOO_BIG;
  }

  return ERR_GENERIC;
}

function plusButtonFor(error: unknown): string | null {
  if (plusUnlocksDuration(error)) {
    return PLUS_BUTTON;
  }

  if (plusUnlocksSize(error)) {
    return PLUS_SIZE_BUTTON;
  }

  return null;
}

function replyErrorKey(error: unknown): string {
  const key = errorKey(error);

  if (key === ERR_VIDEO_DURATION_EXCEEDED) {
    return durationReplyKey(error);
  }

  if (key === ERR_FILE_TOO_BIG) {
    return sizeLimitReplyKey(error, currentLimits().plan);
  }

  return key;
}

export async function replyDownloadError(
  context: Context,
  error: unknown,
  replyToMessageId?: number,
) {
  const key = replyErrorKey(error);
  const plusButtonKey = plusButtonFor(error);
  const shouldShowPlus =
    plusButtonKey !== null &&
    currentLimits().plan === 'free' &&
    Boolean(context.me.username);
  const isGroup = context.chat?.type === 'group' || context.chat?.type === 'supergroup';
  const text =
    shouldShowPlus && isGroup
      ? context.t(ERR_PLUS_IN_PRIVATE, { text: context.t(key) })
      : context.t(key);
  const options = {
    reply_parameters: replyParams(replyToMessageId),
    ...(shouldShowPlus && plusButtonKey
      ? {
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: context.t(plusButtonKey),
                  url: `https://t.me/${context.me.username}?start=plus`,
                },
              ],
            ],
          },
        }
      : {}),
  };

  // Locale keys are expected product errors. yt-dlp failures stay in Sentry Issues.
  if (key === ERR_GENERIC) {
    sentry.captureException(sentryError(error));
  }

  try {
    await context.reply(text, options);
  } catch (replyError: unknown) {
    // Groups without send-text rights: do not rethrow into errorHandler (double reply / Sentry loop).
    if (!isExpectedTelegramChatError(replyError)) {
      sentry.captureException(replyError);
    }
  }
}

export type DownloadChatAction = 'typing' | 'upload_photo' | 'upload_video';

export interface ActionIndicator {
  setAction: (action: DownloadChatAction) => void;
}

function sendChatAction(context: Context, action: DownloadChatAction): void {
  if (!context.chatId) {
    return;
  }

  context.api.sendChatAction(context.chatId, action).catch(() => undefined);
}

export async function withActionIndicator<T>(
  context: Context,
  fn: (indicator: ActionIndicator) => Promise<T>,
): Promise<T> {
  let action: DownloadChatAction = 'typing';
  const send = () => {
    sendChatAction(context, action);
  };

  send();

  // Telegram clears a chat action after 5 seconds, so repeat before it expires.
  const actionInterval = setInterval(send, 4_000);

  try {
    return await fn({
      setAction(next) {
        action = next;
        send();
      },
    });
  } finally {
    clearInterval(actionInterval);
  }
}
