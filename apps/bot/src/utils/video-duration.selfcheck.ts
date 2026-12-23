import assert from 'node:assert/strict';
import { ERR_VIDEO_DURATION_EXCEEDED } from '@/constants/i18n';
import { runWithPlan } from '@/plus/plan-context';
import { assertMaxVideoDuration, plusUnlocksDuration } from './video-duration';

function thrown(durationSeconds: number | null) {
  try {
    assertMaxVideoDuration(durationSeconds);
  } catch (error) {
    return error;
  }

  throw new Error('expected duration error');
}

await runWithPlan('free', () => {
  assert.doesNotThrow(() => {
    assertMaxVideoDuration(180);
  });

  const fourMinutes = thrown(240);

  assert.equal(fourMinutes instanceof Error && fourMinutes.message === ERR_VIDEO_DURATION_EXCEEDED, true);
  assert.equal(plusUnlocksDuration(fourMinutes), true);

  const oneHour = thrown(3600);

  assert.equal(plusUnlocksDuration(oneHour), false);

  const unknown = thrown(null);

  assert.equal(plusUnlocksDuration(unknown), false);

  return Promise.resolve();
});

await runWithPlan('plus', () => {
  assert.doesNotThrow(() => {
    assertMaxVideoDuration(1200);
  });
  assert.equal(plusUnlocksDuration(thrown(1201)), false);

  return Promise.resolve();
});

assert.equal(plusUnlocksDuration(new Error(ERR_VIDEO_DURATION_EXCEEDED)), false);
