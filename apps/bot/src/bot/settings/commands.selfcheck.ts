import assert from 'node:assert/strict';
import { GrammyError } from 'grammy';

process.env.ADMIN_TELEGRAM_ID = '42';
process.env.BOT_TOKEN = 'selfcheck';
process.env.DATABASE_URL = 'postgres://selfcheck';
process.env.DONATE_LINK = 'https://example.com';
process.env.REDIS_PASSWORD = 'selfcheck';
process.env.TELEGRAM_API_ROOT = 'http://localhost:8081';

const { adminMenuCommands, isMissingChatError, privateCommandGroup, sameCommands } = await import(
  './commands'
);

function grammyError(description: string) {
  return new GrammyError(
    `Call to 'setMyCommands' failed! (400: ${description})`,
    { description, error_code: 400, ok: false },
    'setMyCommands',
    {},
  );
}

const publicNames = ['start', 'plus', 'donate', 'terms', 'paysupport', 'support'];
const privateArgs = privateCommandGroup().toArgs();

assert.equal(
  privateArgs.scopes.every((entry) =>
    entry.commands.every((command) => publicNames.includes(command.command)),
  ),
  true,
);
assert.equal(
  privateArgs.scopes.some((entry) => entry.scope?.type === 'all_private_chats'),
  true,
);
assert.deepEqual(
  adminMenuCommands().map((command) => command.command),
  [...publicNames, 'grant', 'stats', 'users', 'tariffs'],
);
assert.equal(adminMenuCommands('ru').find((command) => command.command === 'plus')?.description, 'До 20 мин и 500 МБ');
assert.equal(adminMenuCommands('ru').find((command) => command.command === 'terms')?.description, 'Условия Plus');
assert.equal(adminMenuCommands('ru').find((command) => command.command === 'grant')?.description, 'Plus на 7 дней');
assert.equal(adminMenuCommands('ru').find((command) => command.command === 'stats')?.description, 'Статистика');
assert.equal(adminMenuCommands('ru').find((command) => command.command === 'users')?.description, 'Пользователи');
assert.equal(adminMenuCommands('ru').find((command) => command.command === 'tariffs')?.description, 'Тарифы');
assert.equal(isMissingChatError(grammyError('Bad Request: chat not found')), true);
assert.equal(isMissingChatError(grammyError('Bad Request: wrong file identifier')), false);
assert.equal(isMissingChatError(new Error('network down')), false);

const start = { command: 'start', description: 'Start the bot' };
const plus = { command: 'plus', description: 'Plus' };

assert.equal(sameCommands([start, plus], [start, plus]), true);
assert.equal(
  sameCommands([start, plus], [
    { ...start, hasHandler: false },
    { ...plus, hasHandler: false },
  ]),
  true,
);
assert.equal(sameCommands([start, plus], [plus, start]), false);
assert.equal(sameCommands([start], [start, plus]), false);
assert.equal(sameCommands([start, plus], [start, { command: 'plus', description: 'Premium' }]), false);
assert.equal(sameCommands([], []), true);
