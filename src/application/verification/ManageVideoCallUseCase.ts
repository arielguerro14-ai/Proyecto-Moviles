import type { DomainEvent } from '../../domain/shared/events';
import type {
  VideoCallOrigin,
  VideoCallSession,
} from '../../domain/verification/entities/VideoCallSession';
import type { IEventBusPort } from '../../ports/shared/IEventBusPort';
import type { IRingtonePort } from '../../ports/verification/IRingtonePort';
import type { IVideoCallPort } from '../../ports/verification/IVideoCallPort';
import {
  resolveUseCaseRuntime,
  type ResolvedUseCaseRuntime,
  type UseCaseRuntime,
} from './runtime';

export interface ManageVideoCallDependencies {
  readonly seniorId: string;
  readonly origin: VideoCallOrigin;
  readonly videoCall: IVideoCallPort;
  readonly ringtone: IRingtonePort;
  readonly eventBus: IEventBusPort;
  readonly runtime?: UseCaseRuntime;
}

export class ManageVideoCallUseCase {
  private readonly runtime: ResolvedUseCaseRuntime;
  private session: VideoCallSession;

  constructor(private readonly dependencies: ManageVideoCallDependencies) {
    this.runtime = resolveUseCaseRuntime(dependencies.runtime);
    this.session = {
      status: 'idle',
      origin: dependencies.origin,
      elapsedSeconds: 0,
      isMuted: false,
      isCameraEnabled: true,
    };
  }

  get currentSession(): VideoCallSession {
    return this.session;
  }

  async startCall(): Promise<VideoCallSession> {
    if (this.session.status !== 'idle') {
      throw new Error('A video call is already in progress.');
    }
    await this.dependencies.videoCall.startCall();
    this.session = { ...this.session, status: 'ringing' };
    await this.dependencies.ringtone.startRingtone();
    return this.session;
  }

  async answerCall(): Promise<VideoCallSession> {
    this.ensureStatus('ringing', 'Only a ringing call can be answered.');
    await this.dependencies.videoCall.answerCall();
    this.session = { ...this.session, status: 'connected' };
    await this.dependencies.ringtone.stopRingtone();
    return this.session;
  }

  async endCall(): Promise<VideoCallSession> {
    if (this.session.status === 'idle') {
      return this.session;
    }
    await this.dependencies.videoCall.endCall();
    const shouldStopRingtone = this.session.status === 'ringing';
    this.session = {
      ...this.session,
      status: 'idle',
      elapsedSeconds: 0,
    };
    if (shouldStopRingtone) {
      await this.dependencies.ringtone.stopRingtone();
    }
    return this.session;
  }

  async declineCall(): Promise<VideoCallSession> {
    this.ensureStatus('ringing', 'Only a ringing call can be declined.');
    return this.endCall();
  }

  async requestSos(): Promise<void> {
    const event: DomainEvent = {
      type: 'SOSRequested',
      eventId: this.runtime.createId(),
      occurredAt: this.runtime.now(),
      seniorId: this.dependencies.seniorId,
      alertId: this.runtime.createId(),
      requestedAt: this.runtime.now(),
      kind: 'sos_manual',
    };
    await this.dependencies.eventBus.publish(event);
  }

  async toggleMute(): Promise<VideoCallSession> {
    await this.dependencies.videoCall.toggleMute();
    this.session = { ...this.session, isMuted: !this.session.isMuted };
    return this.session;
  }

  async toggleCamera(): Promise<VideoCallSession> {
    await this.dependencies.videoCall.toggleCamera();
    this.session = { ...this.session, isCameraEnabled: !this.session.isCameraEnabled };
    return this.session;
  }

  setElapsedSeconds(seconds: number): VideoCallSession {
    if (!Number.isFinite(seconds) || seconds < 0) {
      throw new RangeError('Call elapsed seconds must be a finite non-negative number.');
    }
    this.session = { ...this.session, elapsedSeconds: Math.floor(seconds) };
    return this.session;
  }

  private ensureStatus(status: VideoCallSession['status'], message: string): void {
    if (this.session.status !== status) {
      throw new Error(message);
    }
  }
}
