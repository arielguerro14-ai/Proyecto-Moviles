import type { DomainEvent } from '../../domain/shared/events';
import type { WellbeingRequest } from '../../domain/verification/entities/WellbeingRequest';
import type { VideoCallStatus } from '../../domain/verification/entities/VideoCallSession';
import { RiskEscalationDomainService } from '../../domain/verification/services/RiskEscalationDomainService';
import {
  buildAutoCheckPrompt,
  getRiskPolicy,
  type RiskLevel,
} from '../../domain/verification/value-objects/RiskLevel';
import type { IEventBusPort } from '../../ports/shared/IEventBusPort';
import type { IAutoCheckSchedulerPort } from '../../ports/verification/IAutoCheckSchedulerPort';
import type { IVideoCallPort } from '../../ports/verification/IVideoCallPort';
import type { IWellbeingRequestRepository } from '../../ports/verification/IWellbeingRequestRepository';
import {
  resolveUseCaseRuntime,
  type ResolvedUseCaseRuntime,
  type UseCaseRuntime,
} from './runtime';

export interface RunAutoCheckSchedulerDependencies {
  readonly seniorId: string;
  readonly seniorName: string;
  readonly riskLevel: RiskLevel;
  readonly scheduler: IAutoCheckSchedulerPort;
  readonly requests: IWellbeingRequestRepository;
  readonly eventBus: IEventBusPort;
  readonly videoCall: IVideoCallPort;
  readonly getVideoCallStatus?: () => VideoCallStatus;
  readonly runtime?: UseCaseRuntime;
}

export class RunAutoCheckSchedulerUseCase {
  private readonly runtime: ResolvedUseCaseRuntime;
  private readonly escalationService = new RiskEscalationDomainService();
  private readonly unsubscribe: Array<() => void>;
  private readonly callsStartedForEscalation = new Set<string>();
  private riskLevel: RiskLevel;
  private remainingSeconds: number;
  private lastTickAt: string;
  private dailyCount = 0;
  private countDay: string;
  private paused = false;
  private activeRequestId: string | null = null;
  private started = false;

  constructor(private readonly dependencies: RunAutoCheckSchedulerDependencies) {
    this.runtime = resolveUseCaseRuntime(dependencies.runtime);
    this.riskLevel = dependencies.riskLevel;
    this.remainingSeconds = this.intervalSeconds;
    this.lastTickAt = this.runtime.now();
    this.countDay = this.lastTickAt.slice(0, 10);
    this.unsubscribe = [
      dependencies.eventBus.subscribe('SeniorCheckedIn', async (event) => {
        if (event.seniorId === dependencies.seniorId) {
          await this.handleSeniorCheckedIn();
        }
      }),
      dependencies.eventBus.subscribe('WellbeingRequestResponded', async (event) => {
        if (event.seniorId === dependencies.seniorId) {
          await this.handleResponse(event.requestId);
        }
      }),
    ];
  }

  get nextAutoCheckSeconds(): number {
    return this.remainingSeconds;
  }

  get autoChecksToday(): number {
    this.resetDailyCountIfNeeded();
    return this.dailyCount;
  }

  get currentRiskLevel(): RiskLevel {
    return this.riskLevel;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  async start(): Promise<void> {
    if (this.started) {
      return;
    }
    this.started = true;
    const pending = await this.dependencies.requests.findPendingBySeniorId(
      this.dependencies.seniorId,
    );
    if (pending) {
      this.activeRequestId = pending.id;
      if (!pending.escalatedOnTimeout) {
        await this.scheduleGracePeriod(pending);
      }
      return;
    }
    await this.scheduleCountdownTick();
  }

  async tick(elapsedSeconds = 1): Promise<WellbeingRequest | null> {
    if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) {
      throw new RangeError('Elapsed seconds must be a finite positive number.');
    }
    this.lastTickAt = this.runtime.now();
    if (this.paused || await this.hasPendingRequest()) {
      return null;
    }

    this.remainingSeconds = Math.max(0, this.remainingSeconds - elapsedSeconds);
    if (this.remainingSeconds === 0) {
      return this.triggerNow();
    }

    await this.scheduleCountdownTick();
    return null;
  }

  async triggerNow(): Promise<WellbeingRequest> {
    const existing = await this.dependencies.requests.findPendingBySeniorId(
      this.dependencies.seniorId,
    );
    if (existing) {
      this.activeRequestId = existing.id;
      return existing;
    }

    await this.cancelCountdown();
    this.remainingSeconds = 0;
    this.lastTickAt = this.runtime.now();
    const request: WellbeingRequest = {
      id: this.runtime.createId(),
      status: 'pending',
      kind: getRiskPolicy(this.riskLevel).autoCheckKind,
      origin: 'auto_risk_timer',
      riskLevel: this.riskLevel,
      escalatedOnTimeout: false,
      messagePrompt: buildAutoCheckPrompt(this.riskLevel, this.dependencies.seniorName),
      responseType: null,
      responseMessage: null,
      media: null,
      aiAnalysis: null,
      isAnalyzingAi: false,
      aiError: null,
    };

    await this.dependencies.requests.save(request, this.dependencies.seniorId);
    this.activeRequestId = request.id;
    this.resetDailyCountIfNeeded();
    this.dailyCount += 1;
    await this.dependencies.eventBus.publish({
      type: 'AutoWellbeingAlertFired',
      eventId: this.runtime.createId(),
      occurredAt: this.runtime.now(),
      seniorId: this.dependencies.seniorId,
      alertId: request.id,
      kind: 'inactivity',
      firedAt: this.runtime.now(),
    });
    await this.dependencies.eventBus.publish(this.createdEvent(request));
    await this.scheduleGracePeriod(request);
    return request;
  }

  async trackRequest(request: WellbeingRequest, seniorId: string): Promise<void> {
    if (seniorId !== this.dependencies.seniorId) {
      throw new Error('The request senior does not match this scheduler.');
    }
    const existing = await this.dependencies.requests.findPendingBySeniorId(
      this.dependencies.seniorId,
    );
    if (existing && existing.id !== request.id) {
      throw new Error(`A wellbeing request is already pending for ${this.dependencies.seniorId}.`);
    }

    this.activeRequestId = request.id;
    await this.cancelCountdown();
    await this.scheduleGracePeriod(request);
  }

  async changeRiskLevel(level: RiskLevel): Promise<void> {
    this.riskLevel = level;
    this.remainingSeconds = getRiskPolicy(level).autoAlertIntervalMinutes * 60;
    this.lastTickAt = this.runtime.now();
    await this.cancelCountdown();
    if (!this.paused && !(await this.hasPendingRequest())) {
      this.started = true;
      await this.scheduleCountdownTick();
    }
  }

  async pause(): Promise<void> {
    this.paused = true;
    this.lastTickAt = this.runtime.now();
    await this.cancelCountdown();
  }

  async resume(): Promise<void> {
    if (!this.paused) {
      return;
    }
    this.paused = false;
    this.lastTickAt = this.runtime.now();
    this.started = true;
    await this.scheduleCountdownTick();
  }

  async handleGraceTimeout(requestId: string): Promise<void> {
    const request = await this.dependencies.requests.findById(requestId);
    if (
      !request ||
      request.status !== 'pending' ||
      request.escalatedOnTimeout ||
      this.activeRequestId !== requestId
    ) {
      return;
    }

    const callStatus = this.dependencies.getVideoCallStatus?.() ?? 'idle';
    const decision = this.escalationService.evaluate({
      requestStatus: request.status,
      escalatedOnTimeout: request.escalatedOnTimeout,
      riskLevel: request.riskLevel,
      aiVerdict: request.aiAnalysis?.verdict ?? null,
      gracePeriodElapsed: true,
      videoCallStatus: callStatus,
    });
    const escalatedRequest: WellbeingRequest = {
      ...request,
      escalatedOnTimeout: true,
    };

    let action: 'family_notice' | 'video_call' | 'sos_alert';
    if (decision.shouldNotifyFamily) {
      action = 'family_notice';
    } else if (decision.shouldEscalateSos) {
      action = 'sos_alert';
    } else if (decision.shouldStartVideoCall) {
      action = 'video_call';
    } else {
      return;
    }

    const escalationErrors: unknown[] = [];
    if (decision.shouldStartVideoCall) {
      if (!this.callsStartedForEscalation.has(request.id)) {
        try {
          await this.dependencies.videoCall.startCall();
          this.callsStartedForEscalation.add(request.id);
        } catch (error) {
          escalationErrors.push(error);
        }
      }
    }
    if (decision.shouldEscalateSos) {
      try {
        await this.dependencies.eventBus.publish({
          type: 'SOSRequested',
          eventId: this.runtime.createId(),
          occurredAt: this.runtime.now(),
          seniorId: this.dependencies.seniorId,
          alertId: request.id,
          requestedAt: this.runtime.now(),
          kind: 'sos_escalation',
        });
      } catch (error) {
        escalationErrors.push(error);
      }
    }
    try {
      await this.dependencies.eventBus.publish({
        type: 'WellbeingRequestEscalated',
        eventId: this.runtime.createId(),
        occurredAt: this.runtime.now(),
        seniorId: this.dependencies.seniorId,
        requestId: request.id,
        riskLevel: request.riskLevel,
        action,
      });
    } catch (error) {
      escalationErrors.push(error);
    }
    if (escalationErrors.length > 0) {
      throw new AggregateError(
        escalationErrors,
        `Failed to complete escalation for wellbeing request "${request.id}".`,
      );
    }
    await this.dependencies.requests.save(escalatedRequest, this.dependencies.seniorId);
  }

  async dispose(): Promise<void> {
    this.unsubscribe.forEach((unsubscribe) => unsubscribe());
    await this.cancelCountdown();
    await this.dependencies.scheduler.cancelGraceTimeout();
  }

  private get intervalSeconds(): number {
    return getRiskPolicy(this.riskLevel).autoAlertIntervalMinutes * 60;
  }

  private async scheduleCountdownTick(): Promise<void> {
    if (this.paused || !this.started || await this.hasPendingRequest()) {
      return;
    }
    if (this.remainingSeconds <= 0) {
      await this.triggerNow();
      return;
    }

    const seconds = Math.min(1, this.remainingSeconds);
    await this.dependencies.scheduler.scheduleNextCheck(seconds, async () => {
      await this.tick(this.getElapsedSecondsSinceLastTick());
    });
    await this.dependencies.scheduler.scheduleBackgroundCheck?.(
      this.remainingSeconds,
      async () => {
        await this.tick(this.remainingSeconds);
      },
    );
  }

  private async cancelCountdown(): Promise<void> {
    await this.dependencies.scheduler.cancelScheduledCheck();
    await this.dependencies.scheduler.cancelBackgroundCheck?.();
  }

  private getElapsedSecondsSinceLastTick(): number {
    const lastTickAtMs = Date.parse(this.lastTickAt);
    const now = this.runtime.now();
    const nowMs = Date.parse(now);
    return Number.isFinite(lastTickAtMs) && Number.isFinite(nowMs)
      ? Math.max(1, Math.floor((nowMs - lastTickAtMs) / 1000))
      : 1;
  }

  private async scheduleGracePeriod(request: WellbeingRequest): Promise<void> {
    await this.dependencies.scheduler.cancelGraceTimeout();
    const graceSeconds = getRiskPolicy(request.riskLevel).gracePeriodMinutes * 60;
    await this.dependencies.scheduler.scheduleGraceTimeout(
      graceSeconds,
      async () => this.handleGraceTimeout(request.id),
    );
  }

  private async hasPendingRequest(): Promise<boolean> {
    return (await this.dependencies.requests.findPendingBySeniorId(
      this.dependencies.seniorId,
    )) !== null;
  }

  private async handleSeniorCheckedIn(): Promise<void> {
    const pending = await this.dependencies.requests.findPendingBySeniorId(
      this.dependencies.seniorId,
    );
    if (pending) {
      await this.dependencies.requests.save(
        {
          ...pending,
          status: 'responded',
          responseType: 'message',
          responseMessage: pending.responseMessage ?? 'La persona mayor confirmó que está bien.',
        },
        this.dependencies.seniorId,
      );
    }
    await this.resetAfterResponse();
  }

  private async handleResponse(requestId: string): Promise<void> {
    if (this.activeRequestId && this.activeRequestId !== requestId) {
      return;
    }
    await this.resetAfterResponse();
  }

  private async resetAfterResponse(): Promise<void> {
    await this.dependencies.scheduler.cancelGraceTimeout();
    this.activeRequestId = null;
    this.remainingSeconds = this.intervalSeconds;
    this.lastTickAt = this.runtime.now();
    if (!this.paused && this.started) {
      await this.scheduleCountdownTick();
    }
  }

  private resetDailyCountIfNeeded(): void {
    const currentDay = this.runtime.now().slice(0, 10);
    if (currentDay !== this.countDay) {
      this.countDay = currentDay;
      this.dailyCount = 0;
    }
  }

  private createdEvent(request: WellbeingRequest): DomainEvent {
    return {
      type: 'WellbeingRequestCreated',
      eventId: this.runtime.createId(),
      occurredAt: this.runtime.now(),
      seniorId: this.dependencies.seniorId,
      requestId: request.id,
      origin: request.origin,
      kind: request.kind,
    };
  }
}
