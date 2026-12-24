import assert from 'node:assert/strict';
import {
  parseTariffsCallback,
  tariffCardKeyboard,
  tariffCardText,
  tariffListLabel,
  tariffsListKeyboard,
  type TariffsMenuCopy,
} from './admin-tariffs';

assert.deepEqual(parseTariffsCallback('at:l'), { type: 'list' });
assert.deepEqual(parseTariffsCallback('at:t:1'), { period: '1', type: 'card' });
assert.deepEqual(parseTariffsCallback('at:p:3'), { period: '3', type: 'price' });
assert.deepEqual(parseTariffsCallback('at:x:6'), { period: '6', type: 'ask-off' });
assert.deepEqual(parseTariffsCallback('at:d:12'), { period: '12', type: 'off' });
assert.deepEqual(parseTariffsCallback('at:o:1'), { period: '1', type: 'on' });
assert.equal(parseTariffsCallback('au:p:1'), null);
assert.equal(parseTariffsCallback('at:t:2'), null);

const copy: TariffsMenuCopy = {
  back: 'Назад',
  confirmOff: (name) => `off ${name}`,
  disable: 'Выключить',
  editPrice: 'Изменить цену',
  enable: 'Включить',
  listOff: 'выкл',
  name: (period) => period,
  off: 'Статус: выключен',
  on: 'Статус: продаётся',
  price: (stars) => `Цена: ${String(stars)} ★`,
  title: 'Тарифы Plus',
};

assert.equal(
  tariffListLabel({ enabled: true, period: '1', stars: 150 }, copy),
  '★ 1 · 150',
);
assert.equal(
  tariffListLabel({ enabled: false, period: '3', stars: 400 }, copy),
  '★ 3 · 400 · выкл',
);
assert.equal(
  tariffCardText({ enabled: true, period: '1', stars: 150 }, copy),
  '1\nЦена: 150 ★\nСтатус: продаётся',
);

function keyboardCallbacks(keyboard: ReturnType<typeof tariffsListKeyboard>): string[] {
  return keyboard.inline_keyboard.flat().flatMap((button) => {
    return 'callback_data' in button && button.callback_data ? [button.callback_data] : [];
  });
}

assert.deepEqual(
  keyboardCallbacks(
    tariffsListKeyboard(
      [
        { enabled: true, period: '1', stars: 150 },
        { enabled: false, period: '3', stars: 400 },
      ],
      copy,
    ),
  ),
  ['at:t:1', 'at:t:3'],
);
assert.deepEqual(keyboardCallbacks(tariffCardKeyboard({ enabled: true, period: '6', stars: 700 }, copy)), [
  'at:p:6',
  'at:x:6',
  'at:l',
]);
assert.deepEqual(
  keyboardCallbacks(tariffCardKeyboard({ enabled: false, period: '6', stars: 700 }, copy)),
  ['at:p:6', 'at:o:6', 'at:l'],
);
