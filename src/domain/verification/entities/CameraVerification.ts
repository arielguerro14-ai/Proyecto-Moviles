export type CameraVerificationVerdict = 'bien' | 'atencion' | 'emergencia';

export interface CameraVerification {
  readonly verdict: CameraVerificationVerdict;
  readonly confidence: number;
  readonly summary: string;
  readonly detectedChanges: readonly string[];
  readonly recommendedAction: string;
  readonly frameDiffPercent: number;
}
