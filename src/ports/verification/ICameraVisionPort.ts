import type { CameraVerification } from '../../domain/verification/entities/CameraVerification';
import type { WellbeingMedia } from '../../domain/verification/entities/WellbeingRequest';

export interface ICameraVisionPort {
  analyzeFrames(payload: WellbeingMedia): Promise<CameraVerification>;
}
