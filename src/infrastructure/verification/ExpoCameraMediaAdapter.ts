import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';
import type { WellbeingMedia } from '../../domain/verification/entities/WellbeingRequest';
import type { ICameraCapturePort } from '../../ports/verification/ICameraCapturePort';
import { FrameDiffAdapter } from './FrameDiffAdapter';

interface CameraCapture {
  takePictureAsync(options?: {
    readonly quality?: number;
    readonly skipProcessing?: boolean;
  }): Promise<{ readonly uri: string } | undefined>;
}

export class ExpoCameraMediaAdapter implements ICameraCapturePort {
  constructor(
    private readonly getCamera: () => CameraCapture | null,
    private readonly frameDiff = new FrameDiffAdapter(),
    private readonly frameIntervalMs = 500,
  ) {
    if (!Number.isFinite(frameIntervalMs) || frameIntervalMs < 0) {
      throw new RangeError('Frame interval must be a finite non-negative number.');
    }
  }

  async captureTwoFramesFromCamera(): Promise<WellbeingMedia> {
    const camera = this.getCamera();
    if (!camera) {
      throw new Error('Camera is not ready to capture images.');
    }

    const first = await this.captureAndPrepare(camera);
    await new Promise<void>((resolve) => setTimeout(resolve, this.frameIntervalMs));
    const second = await this.captureAndPrepare(camera);
    return this.buildMedia(first, second);
  }

  async pickPhotoFromGallery(): Promise<WellbeingMedia | null> {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 1,
    });
    if (result.canceled) {
      return null;
    }

    const image = await this.frameDiff.prepareFrame(result.assets[0].uri);
    return this.buildMedia(image, image);
  }

  async pickShortVideoAndExtractFrames(): Promise<WellbeingMedia | null> {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      allowsEditing: false,
      videoMaxDuration: 30,
    });
    if (result.canceled) {
      return null;
    }

    const videoUri = result.assets[0].uri;
    const [first, second] = await Promise.all([
      VideoThumbnails.getThumbnailAsync(videoUri, { time: 0 }),
      VideoThumbnails.getThumbnailAsync(videoUri, { time: 1000 }),
    ]);
    return this.buildMedia(
      await this.frameDiff.prepareFrame(first.uri),
      await this.frameDiff.prepareFrame(second.uri),
    );
  }

  private async captureAndPrepare(camera: CameraCapture): Promise<string> {
    const picture = await camera.takePictureAsync({ quality: 1 });
    if (!picture?.uri) {
      throw new Error('Camera did not return a captured image.');
    }
    return this.frameDiff.prepareFrame(picture.uri);
  }

  private buildMedia(frameA: string, frameB: string): WellbeingMedia {
    return {
      frameA,
      frameB,
      frameDiffPercent: this.frameDiff.calculateDiffPercent(frameA, frameB),
    };
  }
}
