import assert from 'node:assert/strict';
import test from 'node:test';
import { M3DemoSchedulerAdapter } from '../src/infrastructure/verification/M3DemoSchedulerAdapter';

test('expires an active grace period on demand and only once', async () => {
  const scheduler = new M3DemoSchedulerAdapter(() => {});
  let elapsedCount = 0;
  await scheduler.scheduleGraceTimeout(300, async () => {
    elapsedCount += 1;
  });

  await scheduler.fireGraceNow();

  assert.equal(elapsedCount, 1);
  await assert.rejects(scheduler.fireGraceNow(), /no active M3 grace period/i);
});

test('reports timer callback failures to the demo UI handler', async () => {
  const failure = new Error('timer callback failed');
  let reportFailure: ((error: unknown) => void) | null = null;
  const failureReported = new Promise<unknown>((resolve) => {
    reportFailure = resolve;
  });
  const scheduler = new M3DemoSchedulerAdapter((error) => reportFailure?.(error));

  await scheduler.scheduleNextCheck(0.01, async () => {
    throw failure;
  });

  assert.equal(await failureReported, failure);
});
