import assert from 'node:assert/strict';
import { ADMIN_GRANTED, ADMIN_USERS_ID } from '@/constants/i18n';
import { ADMIN_GRANT_DAYS } from '@/constants/limits';
import { i18n } from '../i18n';
import {
  clampUsersPage,
  parseUsersCallback,
  userButtonLabel,
  userDetailKeyboard,
  userDetailText,
  usersBackKeyboard,
  usersListKeyboard,
  usersListText,
  type UsersMenuCopy,
  usersPageCount,
} from './admin-users';

assert.equal(ADMIN_GRANT_DAYS, 7);
assert.equal(usersPageCount(0), 1);
assert.equal(usersPageCount(8), 1);
assert.equal(usersPageCount(9), 2);
assert.equal(clampUsersPage(-1, 20), 0);
assert.equal(clampUsersPage(9, 9), 1);
assert.equal(clampUsersPage(0, 0), 0);

const now = new Date('2026-12-23T00:00:00Z');

assert.equal(
  userButtonLabel(
    { plusUntil: new Date('2026-12-30T00:00:00Z'), telegramId: 11, username: 'plususer' },
    now,
  ),
  '⭐ @plususer · 11',
);
assert.equal(
  userButtonLabel({ plusUntil: new Date('2026-12-01T00:00:00Z'), telegramId: 22, username: null }, now),
  '22',
);

assert.deepEqual(parseUsersCallback('au:p:2'), { page: 2, type: 'page' });
assert.deepEqual(parseUsersCallback('au:u:123:2'), { page: 2, telegramId: 123, type: 'user' });
assert.deepEqual(parseUsersCallback('au:g:123:2'), { page: 2, telegramId: 123, type: 'grant' });
assert.equal(parseUsersCallback('plus:back'), null);

const copy: UsersMenuCopy = {
  back: 'Назад',
  created: (date) => `Появился ${date}`,
  grant: 'Plus на 7 дней',
  grants: (count) => `Выдачи: ${String(count)}`,
  id: (id) => `🆔 ID\n<code>${id}</code>`,
  kind: (kind) => `📋 Тариф: ${kind}`,
  kindAdmin: 'выдача',
  kindFree: 'Plus нет',
  kindMonth: 'месяц',
  kindPrepaid: (months) => `${months} мес.`,
  kindTrial: 'пробный',
  kindYear: 'год',
  missing: 'Пользователь не найден',
  next: '›',
  noUsername: 'Без username',
  payment: (amount, kind, status, date) => {
    return `${String(amount)} ★ · ${kind} · ${status} · ${date}`;
  },
  paymentDonate: 'донат',
  paymentPlus: 'Plus',
  payments: '💳 Платежи',
  paymentsEmpty: 'Платежей нет',
  plusEnded: (date) => `Plus до ${date}, срок вышел`,
  plusUntil: (date) => `⭐ Plus до ${date}`,
  prev: '‹',
  renewNo: 'Автопродление: нет',
  renewYes: 'Автопродление: да',
  statusPaid: 'оплачен',
  statusRefunded: 'возврат',
  title: 'Пользователи',
  trialNo: 'Пробный период не использован',
  trialYes: (date) => `Пробный период: ${date}`,
  username: (username) => `👤 @${username}`,
};

assert.equal(usersListText(copy, 0, 1), 'Пользователи');
assert.equal(usersListText(copy, 1, 3), 'Пользователи\n2/3');

function keyboardCallbacks(keyboard: ReturnType<typeof usersListKeyboard>): string[] {
  return keyboard.inline_keyboard.flat().flatMap((button) => {
    return 'callback_data' in button && button.callback_data ? [button.callback_data] : [];
  });
}

const pageRows = [];

for (let index = 0; index < 9; index = index + 1) {
  pageRows.push({
    plusUntil: null,
    telegramId: 100 + index,
    username: null,
  });
}

assert.deepEqual(
  keyboardCallbacks(usersListKeyboard(pageRows.slice(0, 8), 0, 2, copy, now)),
  [
    'au:u:100:0',
    'au:u:101:0',
    'au:u:102:0',
    'au:u:103:0',
    'au:u:104:0',
    'au:u:105:0',
    'au:u:106:0',
    'au:u:107:0',
    'au:p:1',
  ],
);
assert.deepEqual(keyboardCallbacks(usersListKeyboard(pageRows.slice(8), 1, 2, copy, now)), [
  'au:u:108:1',
  'au:p:0',
]);
assert.deepEqual(keyboardCallbacks(usersBackKeyboard(copy, 1)), ['au:p:1']);

const detailKeyboard = userDetailKeyboard(copy, 11, 1);

assert.deepEqual(keyboardCallbacks(detailKeyboard), ['au:g:11:1', 'au:p:1']);
assert.equal(
  detailKeyboard.inline_keyboard.flat().some((button) => 'copy_text' in button),
  false,
);

const detail = userDetailText(
  {
    createdAt: new Date('2026-12-01T00:00:00Z'),
    monthlyRenew: true,
    plusKind: 'admin',
    plusUntil: new Date('2026-12-30T00:00:00Z'),
    telegramId: 11,
    trialUsedAt: new Date('2026-11-01T00:00:00Z'),
    username: 'plususer',
  },
  [
    {
      amount: 150,
      createdAt: new Date('2026-12-02T00:00:00Z'),
      kind: 'plus',
      status: 'paid',
    },
  ],
  2,
  copy,
  now,
);

assert.equal(detail.includes('<b>⭐ Plus до 30.12.2026</b>'), true);
assert.equal(detail.includes('🆔 ID\n<code>11</code>'), true);
assert.equal(detail.includes('<b>👤 @plususer</b>'), true);
assert.equal(detail.includes('📋 Тариф: <b>выдача</b>'), true);
assert.equal(detail.includes('<i>Появился 01.12.2026</i>'), true);
assert.equal(detail.includes('<b>💳 Платежи</b>'), true);
assert.equal(detail.includes('150 ★ · Plus · оплачен · 02.12.2026'), true);

const prepaidYear = userDetailText(
  {
    createdAt: new Date('2026-12-01T00:00:00Z'),
    monthlyRenew: false,
    plusKind: 'prepaid-12',
    plusUntil: new Date('2027-12-01T00:00:00Z'),
    telegramId: 12,
    trialUsedAt: null,
    username: null,
  },
  [],
  0,
  copy,
  now,
);

assert.equal(prepaidYear.includes('📋 Тариф: <b>год</b>'), true);
assert.equal(prepaidYear.includes('Тариф: 12 мес.'), false);
assert.equal(prepaidYear.includes('<i>Без username</i>'), true);

for (const locale of ['en', 'ru'] as const) {
  const idLine = i18n.t(locale, ADMIN_USERS_ID, { id: '123456789' });
  const granted = i18n.t(locale, ADMIN_GRANTED, { date: '31.12.2026', id: '123456789' });

  assert.equal(idLine.includes('<code>123456789</code>'), true);
  assert.equal(granted.includes('123456789'), true);
}
