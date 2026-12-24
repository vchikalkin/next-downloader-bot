import { GrammyError } from 'grammy';

function innerError(error: unknown): unknown {
  if (error && typeof error === 'object' && 'error' in error) {
    return (error).error;
  }

  return error;
}

/** Telegram refused to talk in this chat. Retrying or reporting it as a crash hides real bugs. */
export function isExpectedTelegramChatError(error: unknown): boolean {
  const inner = innerError(error);

  if (!(inner instanceof GrammyError)) {
    return false;
  }

  if (inner.error_code === 403) {
    return true;
  }

  if (inner.error_code !== 400) {
    return false;
  }

  return /not enough rights|need administrator|CHAT_WRITE_FORBIDDEN|have no rights to send|bot was kicked|bot is not a member/iu.test(
    inner.description,
  );
}
