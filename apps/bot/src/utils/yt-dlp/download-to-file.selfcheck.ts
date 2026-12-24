import assert from 'node:assert/strict';
import { parseYtDlpMeta, parseYtDlpProbe } from './download-to-file';

assert.deepEqual(parseYtDlpMeta('{"description":"hello world","duration":14.5}\n'), {
  caption: 'hello world',
  duration: 14.5,
});

assert.deepEqual(
  parseYtDlpMeta('some log line\n{"description":"  trimmed  ","duration":null}\n'),
  {
    caption: 'trimmed',
    duration: null,
  },
);

assert.deepEqual(parseYtDlpMeta('{"description":"   ","duration":0}'), {
  caption: undefined,
  duration: 0,
});

assert.deepEqual(parseYtDlpMeta('not json at all'), { duration: null });

assert.deepEqual(parseYtDlpProbe('not_live\n36\nshort\n'), {
  duration: 36,
  isShort: true,
  liveStatus: 'not_live',
});
assert.deepEqual(parseYtDlpProbe('not_live\n213\nvideo'), {
  duration: 213,
  isShort: false,
  liveStatus: 'not_live',
});
assert.equal(parseYtDlpProbe('not_live\nNA\nNA').isShort, false);
