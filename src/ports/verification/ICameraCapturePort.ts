import type { WellbeingMedia } from '../../domain/verification/entities/WellbeingRequest';

export interface ICameraCapturePort {
  captureTwoFramesFromCamera(): Promise<WellbeingMedia>;
  pickPhotoFromGallery(): Promise<WellbeingMedia | null>;
  pickShortVideoAndExtractFrames(): Promise<WellbeingMedia | null>;
}
