import assert from 'node:assert/strict';
import test from 'node:test';
import type { DomainEvent } from '../src/domain/shared/events';
import type { CameraVerification } from '../src/domain/verification/entities/CameraVerification';
import type { WellbeingMedia, WellbeingRequest } from '../src/domain/verification/entities/WellbeingRequest';
import type { RiskLevel } from '../src/domain/verification/value-objects/RiskLevel';
import { InMemoryEventBus } from '../src/adapters/shared/InMemoryEventBus';
import { ChangeRiskPolicyUseCase } from '../src/application/verification/ChangeRiskPolicyUseCase';
import { ManageVideoCallUseCase } from '../src/application/verification/ManageVideoCallUseCase';
import { RespondWellbeingUseCase } from '../src/application/verification/RespondWellbeingUseCase';
import { RunAutoCheckSchedulerUseCase } from '../src/application/verification/RunAutoCheckSchedulerUseCase';
import { SendWellbeingRequestUseCase } from '../src/application/verification/SendWellbeingRequestUseCase';
import { ValidateSeniorCameraUseCase } from '../src/application/verification/ValidateSeniorCameraUseCase';
import type { IAutoCheckSchedulerPort } from '../src/ports/verification/IAutoCheckSchedulerPort';
import type { ICameraVisionPort, CameraVisionPayload } from '../src/ports/verification/ICameraVisionPort';
import type { IRingtonePort } from '../src/ports/verification/IRingtonePort';
import type { IVideoCallPort } from '../src/ports/verification/IVideoCallPort';
import type { IWellbeingRequestRepository } from '../src/ports/verification/IWellbeingRequestRepository';

const seniorId = 'senior-1';
const cameraMedia: WellbeingMedia = {
  frameA: 'frame-a',
  frameB: 'frame-b',
  frameDiffPercent: 12,
};
const cameraAnalysis: CameraVerification = {
  verdict: 'bien',
  confidence: 98,
  summary: 'La persona parece estar bien.',
  detectedChanges: [],
  recommendedAction: 'Continuar monitoreando.',
  frameDiffPercent: 12,
};

class MemoryWellbeingRequests implements IWellbeingRequestRepository {
  private readonly requests = new Map<string, { request: WellbeingRequest; seniorId: string }>();

  async findById(requestId: string): Promise<WellbeingRequest | null> {
    return this.requests.get(requestId)?.request ?? null;
  }

  async findPendingBySeniorId(id: string): Promise<WellbeingRequest | null> {
    for (const entry of this.requests.values()) {
      if (entry.seniorId === id && entry.request.status === 'pending') {
        return entry.request;
      }
    }
    return null;
  }

  async save(request: WellbeingRequest, id: string): Promise<void> {
    this.requests.set(request.id, { request, seniorId: id });
  }
}

class FakeScheduler implements IAutoCheckSchedulerPort {
  nextSeconds: number | null = null;
  nextCallback: (() => Promise<void>) | null = null;
  graceSeconds: number | null = null;
  graceCallback: (() => Promise<void>) | null = null;

  async scheduleNextCheck(seconds: number, onElapsed: () => Promise<void>): Promise<void> {
    this.nextSeconds = seconds;
    this.nextCallback = onElapsed;
  }

  async cancelScheduledCheck(): Promise<void> {
    this.nextSeconds = null;
    this.nextCallback = null;
  }

  async scheduleGraceTimeout(seconds: number, onElapsed: () => Promise<void>): Promise<void> {
    this.graceSeconds = seconds;
    this.graceCallback = onElapsed;
  }

  async cancelGraceTimeout(): Promise<void> {
    this.graceSeconds = null;
    this.graceCallback = null;
  }

  async fireNext(): Promise<void> {
    const callback = this.nextCallback;
    this.nextCallback = null;
    await callback?.();
  }

  async fireGrace(): Promise<void> {
    await this.graceCallback?.();
  }
}

class FakeVideoCall implements IVideoCallPort {
  readonly calls: string[] = [];
  failToStart: Error | null = null;

  async startCall(): Promise<void> {
    this.calls.push('start');
    if (this.failToStart) {
      throw this.failToStart;
    }
  }

  async answerCall(): Promise<void> {
    this.calls.push('answer');
  }

  async endCall(): Promise<void> {
    this.calls.push('end');
  }

  async toggleMute(): Promise<void> {
    this.calls.push('mute');
  }

  async toggleCamera(): Promise<void> {
    this.calls.push('camera');
  }
}

class FakeRingtone implements IRingtonePort {
  readonly calls: string[] = [];

  async startRingtone(): Promise<void> {
    this.calls.push('start');
  }

  async stopRingtone(): Promise<void> {
    this.calls.push('stop');
  }
}

class FakeCameraVision implements ICameraVisionPort {
  payload: CameraVisionPayload | null = null;
  error: Error | null = null;

  async analyzeFrames(payload: CameraVisionPayload): Promise<CameraVerification> {
    this.payload = payload;
    if (this.error) {
      throw this.error;
    }
    return cameraAnalysis;
  }
}

function createFixture(riskLevel: RiskLevel = 'bajo') {
  const eventBus = new InMemoryEventBus();
  const requests = new MemoryWellbeingRequests();
  const schedulerPort = new FakeScheduler();
  const videoCall = new FakeVideoCall();
  let id = 0;
  const runtime = {
    createId: () => `test-${++id}`,
    now: () => '2026-12-30T10:00:00.000Z',
  };
  const scheduler = new RunAutoCheckSchedulerUseCase({
    seniorId,
    seniorName: 'Elena',
    riskLevel,
    scheduler: schedulerPort,
    requests,
    eventBus,
    videoCall,
    runtime,
  });

  return { eventBus, requests, schedulerPort, videoCall, scheduler, runtime };
}

test('changes risk policy, resets countdown, and publishes the new g threshold', async () => {
  const fixture = createFixture();
  const policyEvents: Extract<DomainEvent, { type: 'RiskPolicyUpdated' }>[] = [];
  fixture.eventBus.subscribe('RiskPolicyUpdated', (event) => {
    policyEvents.push(event);
  });
  await fixture.scheduler.start();
  await fixture.scheduler.tick(20);

  const useCase = new ChangeRiskPolicyUseCase(
    fixture.scheduler,
    fixture.eventBus,
    fixture.runtime,
  );
  await useCase.execute({
    policyId: 'policy-1',
    updatedBy: 'family-1',
    riskLevel: 'medio',
  });

  assert.equal(fixture.scheduler.nextAutoCheckSeconds, 7200);
  assert.equal(policyEvents[0]?.inactivityThresholdG, 2.2);
  assert.equal(policyEvents[0]?.autoAlertIntervalMinutes, 120);
  await fixture.scheduler.dispose();
});

test('ticks down and automatically creates one request with a grace period at zero', async () => {
  const fixture = createFixture();
  const events: DomainEvent[] = [];
  fixture.eventBus.subscribe('AutoWellbeingAlertFired', (event) => {
    events.push(event);
  });
  fixture.eventBus.subscribe('WellbeingRequestCreated', (event) => {
    events.push(event);
  });
  await fixture.scheduler.start();

  const request = await fixture.scheduler.tick(14_400);

  assert.equal(request?.origin, 'auto_risk_timer');
  assert.equal(request?.kind, 'message_or_media');
  assert.equal(fixture.scheduler.autoChecksToday, 1);
  assert.equal(fixture.schedulerPort.graceSeconds, 1200);
  assert.equal(events.length, 2);
  assert.equal(fixture.scheduler.nextAutoCheckSeconds, 0);
  await fixture.scheduler.dispose();
});

test('escalates an unanswered low-risk check to a family notice only once', async () => {
  const fixture = createFixture('bajo');
  const events: Extract<DomainEvent, { type: 'WellbeingRequestEscalated' }>[] = [];
  fixture.eventBus.subscribe('WellbeingRequestEscalated', (event) => {
    events.push(event);
  });
  const request = await fixture.scheduler.triggerNow();

  await fixture.schedulerPort.fireGrace();
  await fixture.schedulerPort.fireGrace();

  assert.equal((await fixture.requests.findById(request.id))?.escalatedOnTimeout, true);
  assert.equal(events.length, 1);
  assert.equal(events[0]?.action, 'family_notice');
  assert.deepEqual(fixture.videoCall.calls, []);
  await fixture.scheduler.dispose();
});

test('escalates medium and high risk according to their call and SOS policies', async () => {
  const medium = createFixture('medio');
  const mediumActions: Extract<DomainEvent, { type: 'WellbeingRequestEscalated' }>[] = [];
  medium.eventBus.subscribe('WellbeingRequestEscalated', (event) => {
    mediumActions.push(event);
  });
  await medium.scheduler.triggerNow();
  await medium.schedulerPort.fireGrace();
  assert.deepEqual(medium.videoCall.calls, ['start']);
  assert.equal(mediumActions[0]?.action, 'video_call');
  await medium.scheduler.dispose();

  const high = createFixture('alto');
  const highActions: Extract<DomainEvent, { type: 'WellbeingRequestEscalated' }>[] = [];
  const sosEvents: Extract<DomainEvent, { type: 'SOSRequested' }>[] = [];
  high.eventBus.subscribe('WellbeingRequestEscalated', (event) => {
    highActions.push(event);
  });
  high.eventBus.subscribe('SOSRequested', (event) => {
    sosEvents.push(event);
  });
  await high.scheduler.triggerNow();
  await high.schedulerPort.fireGrace();
  assert.deepEqual(high.videoCall.calls, ['start']);
  assert.equal(highActions[0]?.action, 'sos_alert');
  assert.equal(sosEvents[0]?.kind, 'sos_escalation');
  await high.scheduler.dispose();
});

test('still dispatches SOS when the priority video call fails and reports the error', async () => {
  const fixture = createFixture('alto');
  const request = await fixture.scheduler.triggerNow();
  const sosEvents: Extract<DomainEvent, { type: 'SOSRequested' }>[] = [];
  fixture.eventBus.subscribe('SOSRequested', (event) => {
    sosEvents.push(event);
  });
  fixture.videoCall.failToStart = new Error('call unavailable');

  await assert.rejects(fixture.schedulerPort.fireGrace(), AggregateError);

  assert.equal(sosEvents.length, 1);
  assert.equal(sosEvents[0]?.alertId, request.id);
  assert.equal((await fixture.requests.findById(request.id))?.escalatedOnTimeout, false);
  await fixture.scheduler.dispose();
});

test('pause and resume preserve countdown; triggerNow starts a check on demand', async () => {
  const fixture = createFixture();
  await fixture.scheduler.start();
  await fixture.scheduler.tick(30);
  const secondsBeforePause = fixture.scheduler.nextAutoCheckSeconds;

  await fixture.scheduler.pause();
  await fixture.scheduler.tick(15);
  assert.equal(fixture.scheduler.nextAutoCheckSeconds, secondsBeforePause);
  assert.equal(fixture.scheduler.isPaused, true);

  await fixture.scheduler.resume();
  assert.equal(fixture.schedulerPort.nextSeconds, 1);
  const request = await fixture.scheduler.triggerNow();
  assert.equal(request.origin, 'auto_risk_timer');
  assert.equal(await fixture.scheduler.triggerNow(), request);
  await fixture.scheduler.dispose();
});

test('a senior check-in closes a pending request and resets the countdown', async () => {
  const fixture = createFixture();
  await fixture.scheduler.start();
  const request = await fixture.scheduler.triggerNow();

  await fixture.eventBus.publish({
    type: 'SeniorCheckedIn',
    eventId: 'checkin-event',
    occurredAt: '2026-12-30T10:00:00.000Z',
    seniorId,
    checkedInAt: '2026-12-30T10:00:00.000Z',
    source: 'manual',
  });

  assert.equal((await fixture.requests.findById(request.id))?.status, 'responded');
  assert.equal(fixture.scheduler.nextAutoCheckSeconds, 14_400);
  assert.equal(fixture.schedulerPort.graceCallback, null);
  await fixture.scheduler.dispose();
});

test('manual requests preserve editable content and written responses reset the timer', async () => {
  const fixture = createFixture();
  const useCase = new SendWellbeingRequestUseCase(
    fixture.requests,
    fixture.scheduler,
    fixture.eventBus,
    fixture.runtime,
  );
  const request = await useCase.execute({
    seniorId,
    kind: 'photo_video',
    messagePrompt: '  ¿Puedes enviarnos una foto?  ',
  });
  assert.equal(request.messagePrompt, '¿Puedes enviarnos una foto?');
  assert.equal(request.origin, 'manual');

  const validateCamera = new ValidateSeniorCameraUseCase(
    new FakeCameraVision(),
    fixture.videoCall,
  );
  const respond = new RespondWellbeingUseCase(
    fixture.requests,
    validateCamera,
    fixture.videoCall,
    fixture.eventBus,
    fixture.runtime,
  );
  const response = await respond.execute({
    seniorId,
    requestId: request.id,
    responseType: 'message',
    message: 'Estoy bien.',
  });

  assert.equal(response.status, 'responded');
  assert.equal(response.responseMessage, 'Estoy bien.');
  assert.equal(fixture.scheduler.nextAutoCheckSeconds, 14_400);
  assert.equal(fixture.schedulerPort.graceCallback, null);
  await fixture.scheduler.dispose();
});

test('photo and video responses automatically send both frames and risk to AI', async () => {
  const fixture = createFixture('alto');
  const request = await new SendWellbeingRequestUseCase(
    fixture.requests,
    fixture.scheduler,
    fixture.eventBus,
    fixture.runtime,
  ).execute({
    seniorId,
    kind: 'photo_video',
    messagePrompt: 'Envíanos una foto o video.',
  });
  const cameraVision = new FakeCameraVision();
  const respond = new RespondWellbeingUseCase(
    fixture.requests,
    new ValidateSeniorCameraUseCase(cameraVision, fixture.videoCall),
    fixture.videoCall,
    fixture.eventBus,
    fixture.runtime,
  );

  const response = await respond.execute({
    seniorId,
    requestId: request.id,
    responseType: 'photo_video',
    media: cameraMedia,
  });

  assert.deepEqual(cameraVision.payload, {
    frameA: 'frame-a',
    frameB: 'frame-b',
    frameDiffPercent: 12,
    riskLevel: 'alto',
  });
  assert.deepEqual(response.aiAnalysis, cameraAnalysis);
  assert.equal(response.isAnalyzingAi, false);
  await fixture.scheduler.dispose();
});

test('AI failures return a clear error and start a video-call fallback', async () => {
  const videoCall = new FakeVideoCall();
  const cameraVision = new FakeCameraVision();
  cameraVision.error = new Error('vision service unavailable');
  const validate = new ValidateSeniorCameraUseCase(cameraVision, videoCall);

  const result = await validate.execute({ media: cameraMedia, riskLevel: 'medio' });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error, /vision service unavailable/);
    assert.equal(result.fallbackStarted, true);
  }
  assert.deepEqual(videoCall.calls, ['start']);
});

test('reports both AI and fallback call failures instead of hiding either', async () => {
  const videoCall = new FakeVideoCall();
  const cameraVision = new FakeCameraVision();
  cameraVision.error = new Error('AI unavailable');
  videoCall.failToStart = new Error('call service unavailable');

  const result = await new ValidateSeniorCameraUseCase(cameraVision, videoCall)
    .execute({ media: cameraMedia, riskLevel: 'bajo' });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error, /AI unavailable/);
    assert.match(result.error, /call service unavailable/);
    assert.equal(result.fallbackStarted, false);
  }
});

test('manages ringing, answering, rejection, toggles, and SOS requests', async () => {
  const fixture = createFixture();
  const ringtone = new FakeRingtone();
  const manager = new ManageVideoCallUseCase({
    seniorId,
    origin: 'manual',
    videoCall: fixture.videoCall,
    ringtone,
    eventBus: fixture.eventBus,
    runtime: fixture.runtime,
  });
  const sosEvents: Extract<DomainEvent, { type: 'SOSRequested' }>[] = [];
  fixture.eventBus.subscribe('SOSRequested', (event) => {
    sosEvents.push(event);
  });

  assert.equal((await manager.startCall()).status, 'ringing');
  assert.equal((await manager.answerCall()).status, 'connected');
  assert.equal((await manager.toggleMute()).isMuted, true);
  assert.equal((await manager.toggleCamera()).isCameraEnabled, false);
  assert.equal(manager.setElapsedSeconds(42).elapsedSeconds, 42);
  await manager.requestSos();
  assert.equal(sosEvents[0]?.kind, 'sos_manual');
  assert.equal((await manager.endCall()).status, 'idle');
  assert.deepEqual(ringtone.calls, ['start', 'stop']);

  await manager.startCall();
  assert.equal((await manager.declineCall()).status, 'idle');
  assert.deepEqual(ringtone.calls, ['start', 'stop', 'start', 'stop']);
});

test('propagates scheduler and repository operation failures', async () => {
  const fixture = createFixture();
  const badScheduler: IAutoCheckSchedulerPort = {
    scheduleNextCheck: async () => { throw new Error('timer unavailable'); },
    cancelScheduledCheck: async () => {},
    scheduleGraceTimeout: async () => {},
    cancelGraceTimeout: async () => {},
  };
  const broken = new RunAutoCheckSchedulerUseCase({
    seniorId,
    seniorName: 'Elena',
    riskLevel: 'bajo',
    scheduler: badScheduler,
    requests: fixture.requests,
    eventBus: fixture.eventBus,
    videoCall: fixture.videoCall,
  });

  await assert.rejects(broken.start(), /timer unavailable/);
  await broken.dispose();
  await fixture.scheduler.dispose();
});
