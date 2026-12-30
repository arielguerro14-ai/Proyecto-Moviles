import type { RiskLevel } from '../value-objects/RiskLevel';
import type { CameraVerification } from './CameraVerification';

export type WellbeingRequestStatus = 'idle' | 'pending' | 'responded';
export type WellbeingRequestOrigin = 'manual' | 'auto_risk_timer';
export type WellbeingResponseType = 'photo_video' | 'message' | 'call';

export interface WellbeingMedia {
  readonly frameA: string | null;
  readonly frameB: string | null;
  readonly frameDiffPercent: number | null;
}

export interface WellbeingRequest {
  readonly id: string;
  readonly status: WellbeingRequestStatus;
  readonly kind: 'photo_video' | 'message_or_media';
  readonly origin: WellbeingRequestOrigin;
  readonly riskLevel: RiskLevel;
  readonly escalatedOnTimeout: boolean;
  readonly messagePrompt: string;
  readonly responseType: WellbeingResponseType | null;
  readonly responseMessage: string | null;
  readonly media: WellbeingMedia | null;
  readonly aiAnalysis: CameraVerification | null;
  readonly isAnalyzingAi: boolean;
  readonly aiError: string | null;
}
