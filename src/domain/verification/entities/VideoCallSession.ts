export type VideoCallStatus = 'idle' | 'ringing' | 'connected';
export type VideoCallOrigin = 'manual' | 'camera_fallback' | 'risk_escalation';

export interface VideoCallSession {
  readonly status: VideoCallStatus;
  readonly origin: VideoCallOrigin;
  readonly elapsedSeconds: number;
  readonly isMuted: boolean;
  readonly isCameraEnabled: boolean;
}
