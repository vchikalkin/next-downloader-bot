import assert from 'node:assert/strict';
import type { Context } from '../../context';

process.env.ADMIN_TELEGRAM_ID = '42';
process.env.BOT_TOKEN = 'selfcheck';
process.env.DATABASE_URL = 'postgres://selfcheck';
process.env.DONATE_LINK = 'https://example.com';
process.env.REDIS_PASSWORD = 'selfcheck';
process.env.TELEGRAM_API_ROOT = 'http://localhost:8081';

const { withActionIndicator } = await import('./chat');

const actions: string[] = [];
const context = {
  api: {
    sendChatAction(chatId: number, action: string) {
      assert.equal(chatId, 1);
      actions.push(action);

      return Promise.resolve(true);
    },
  },
  chatId: 1,
} as unknown as Context;

await withActionIndicator(context, (indicator) => {
  assert.deepEqual(actions, ['typing']);
  indicator.setAction('upload_photo');
  assert.deepEqual(actions, ['typing', 'upload_photo']);
  indicator.setAction('upload_video');
  assert.deepEqual(actions, ['typing', 'upload_photo', 'upload_video']);

  return Promise.resolve();
});
