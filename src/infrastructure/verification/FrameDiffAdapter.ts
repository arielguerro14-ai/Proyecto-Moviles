import { toByteArray } from 'base64-js';
import * as jpeg from 'jpeg-js';

const FRAME_WIDTH = 160;

export class FrameDiffAdapter {
  async prepareFrame(uri: string): Promise<string> {
    const ImageManipulator = await import('expo-image-manipulator');
    const image = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: FRAME_WIDTH } }],
      {
        compress: 0.75,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      },
    );

    if (!image.base64) {
      throw new Error('Image processing did not return frame data.');
    }

    return `data:image/jpeg;base64,${image.base64}`;
  }

  calculateDiffPercent(frameA: string, frameB: string): number {
    const decodedA = jpeg.decode(toByteArray(this.getBase64(frameA)), {
      useTArray: true,
    });
    const decodedB = jpeg.decode(toByteArray(this.getBase64(frameB)), {
      useTArray: true,
    });

    if (
      decodedA.width !== decodedB.width ||
      decodedA.height !== decodedB.height ||
      decodedA.data.length !== decodedB.data.length
    ) {
      throw new Error('Frames must have matching dimensions to compare.');
    }

    let difference = 0;
    let channelCount = 0;
    for (let index = 0; index < decodedA.data.length; index += 4) {
      for (let channel = 0; channel < 3; channel += 1) {
        difference += Math.abs(decodedA.data[index + channel] - decodedB.data[index + channel]);
        channelCount += 1;
      }
    }

    return channelCount === 0 ? 0 : (difference / (channelCount * 255)) * 100;
  }

  private getBase64(image: string): string {
    const match = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(image);
    if (!match?.[1]) {
      throw new Error('Frame data must be a base64-encoded image.');
    }
    return match[1];
  }
}
