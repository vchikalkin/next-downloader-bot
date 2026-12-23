import * as sentry from '@sentry/node';
import { ERR_FILE_TOO_BIG, ERR_GENERIC, PLUS_BUTTON } from '@/constants/i18n';
import { sentryError } from '@/plus/db';
import { currentLimits } from '@/plus/plan-context';
import { plusUnlocksDuration } from '@/utils/video-duration';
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

export async function replyDownloadError(
  context: Context,
  error: unknown,
  replyToMessageId?: number,
) {
  const key = errorKey(error);
  const text = context.t(key);
  const shouldShowPlus =
    plusUnlocksDuration(error) &&
    currentLimits().plan === 'free' &&
    Boolean(context.me.username);
  const options = {
    reply_parameters: replyParams(replyToMessageId),
    ...(shouldShowPlus
      ? {
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: context.t(PLUS_BUTTON),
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

export async function withActionIndicator<T>(context: Context, fn: () => Promise<T>): Promise<T> {
  const typingInterval = setInterval(() => {
    if (!context.chatId) {
      return;
    }

    context.api.sendChatAction(context.chatId, 'upload_document').catch(() => undefined);
  }, 3_000);

  try {
    return await fn();
  } finally {
    clearInterval(typingInterval);
  }
}
