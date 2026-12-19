import assert from 'node:assert/strict';
import { GrammyError } from 'grammy';
import { isExpectedTelegramChatError } from './telegram-errors';

function grammyError(code: number, description: string): GrammyError {
  return new GrammyError(
    `Call to 'sendMessage' failed! (${String(code)}: ${description})`,
    { description, error_code: code, ok: false },
    'sendMessage',
    {},
  );
}

assert.equal(
  isExpectedTelegramChatError(grammyError(400, 'Bad Request: not enough rights to send text messages to the chat')),
  true,
);
assert.equal(
  isExpectedTelegramChatError(grammyError(400, 'Bad Request: not enough rights to send videos to the chat')),
  true,
);
assert.equal(isExpectedTelegramChatError(grammyError(403, 'Forbidden: bot was kicked from the group chat')), true);
assert.equal(isExpectedTelegramChatError({ error: grammyError(403, 'Forbidden: bot was blocked by the user') }), true);
assert.equal(isExpectedTelegramChatError(grammyError(400, 'Bad Request: wrong file identifier')), false);
assert.equal(isExpectedTelegramChatError(new Error('network down')), false);
