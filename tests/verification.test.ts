import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAutoCheckPrompt,
  formatCountdownMmSs,
  getRiskPolicy,
} from '../src/domain/verification/value-objects/RiskLevel';
import {
  RiskEscalationDomainService,
  type RiskEscalationInput,
} from '../src/domain/verification/services/RiskEscalationDomainService';

test('defines the exact automatic-check policies for every risk level', () => {
  assert.deepEqual(
    (['bajo', 'medio', 'alto'] as const).map((level) => getRiskPolicy(level)),
    [
      {
        inactivityThresholdG: 2.5,
        autoAlertIntervalMinutes: 240,
        autoCheckKind: 'message_or_media',
        gracePeriodMinutes: 20,
        timeoutAction: 'notify_family',
      },
      {
        inactivityThresholdG: 2.2,
        autoAlertIntervalMinutes: 120,
        autoCheckKind: 'photo_video',
        gracePeriodMinutes: 10,
        timeoutAction: 'video_call',
      },
      {
        inactivityThresholdG: 2.0,
        autoAlertIntervalMinutes: 45,
        autoCheckKind: 'photo_video',
        gracePeriodMinutes: 5,
        timeoutAction: 'priority_video_call_and_sos',
      },
    ],
  );
});

test('builds prompts appropriate to the requested response kind', () => {
  assert.match(buildAutoCheckPrompt('bajo', 'Elena'), /Elena/);
  assert.match(buildAutoCheckPrompt('bajo', 'Elena'), /responde a este mensaje/);
  assert.match(buildAutoCheckPrompt('medio', 'Elena'), /foto o video/);
});

test('formats countdowns as minutes and seconds and rejects invalid values', () => {
  assert.equal(formatCountdownMmSs(0), '00:00');
  assert.equal(formatCountdownMmSs(59.9), '00:59');
  assert.equal(formatCountdownMmSs(3600), '60:00');
  assert.throws(() => formatCountdownMmSs(-1), RangeError);
  assert.throws(() => formatCountdownMmSs(Number.NaN), RangeError);
  assert.throws(() => formatCountdownMmSs(Number.POSITIVE_INFINITY), RangeError);
});

const service = new RiskEscalationDomainService();
const defaultInput: RiskEscalationInput = {
  requestStatus: 'pending',
  escalatedOnTimeout: false,
  riskLevel: 'bajo',
  aiVerdict: null,
  gracePeriodElapsed: false,
  videoCallStatus: 'idle',
};

function evaluate(overrides: Partial<RiskEscalationInput> = {}) {
  return service.evaluate({ ...defaultInput, ...overrides });
}

test('notifies family after a low-risk request times out', () => {
  assert.deepEqual(
    evaluate({ gracePeriodElapsed: true }),
    {
      shouldContinueMonitoring: true,
      shouldStartVideoCall: false,
      isVideoCallPriority: false,
      shouldEscalateSos: false,
      shouldNotifyFamily: true,
    },
  );
});

test('starts a video call after a medium-risk request times out', () => {
  const decision = evaluate({
    riskLevel: 'medio',
    gracePeriodElapsed: true,
  });

  assert.equal(decision.shouldContinueMonitoring, false);
  assert.equal(decision.shouldStartVideoCall, true);
  assert.equal(decision.shouldEscalateSos, false);
});

test('starts a priority call and escalates SOS after a high-risk timeout', () => {
  const decision = evaluate({
    riskLevel: 'alto',
    gracePeriodElapsed: true,
  });

  assert.equal(decision.shouldContinueMonitoring, false);
  assert.equal(decision.shouldStartVideoCall, true);
  assert.equal(decision.isVideoCallPriority, true);
  assert.equal(decision.shouldEscalateSos, true);
});

test('does not repeat timeout escalation already recorded on the request', () => {
  const decision = evaluate({
    riskLevel: 'alto',
    gracePeriodElapsed: true,
    escalatedOnTimeout: true,
  });

  assert.equal(decision.shouldContinueMonitoring, true);
  assert.equal(decision.shouldStartVideoCall, false);
  assert.equal(decision.shouldEscalateSos, false);
});

test('escalates an emergency AI verdict and avoids starting a duplicate call', () => {
  const decision = evaluate({
    riskLevel: 'alto',
    aiVerdict: 'emergencia',
    videoCallStatus: 'connected',
  });

  assert.equal(decision.shouldEscalateSos, true);
  assert.equal(decision.isVideoCallPriority, true);
  assert.equal(decision.shouldStartVideoCall, false);
});

test('starts a call for an attention verdict, but not when one is already ringing', () => {
  const decision = evaluate({
    aiVerdict: 'atencion',
    videoCallStatus: 'ringing',
  });

  assert.equal(decision.shouldContinueMonitoring, false);
  assert.equal(decision.shouldStartVideoCall, false);
  assert.equal(decision.shouldEscalateSos, false);
});

test('uses an attention verdict ahead of a low-risk timeout notification', () => {
  const decision = evaluate({
    aiVerdict: 'atencion',
    gracePeriodElapsed: true,
  });

  assert.equal(decision.shouldStartVideoCall, true);
  assert.equal(decision.shouldNotifyFamily, false);
});
