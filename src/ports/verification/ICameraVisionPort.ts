import type { CameraVerification } from '../../domain/verification/entities/CameraVerification';
import type { RiskLevel } from '../../domain/verification/value-objects/RiskLevel';

export interface CameraVisionPayload {
  readonly frameA: string;
  readonly frameB: string;
  readonly frameDiffPercent: number;
  readonly riskLevel: RiskLevel;
}

export interface ICameraVisionPort {
  analyzeFrames(payload: CameraVisionPayload): Promise<CameraVerification>;
}
