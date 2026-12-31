import type { CameraVerification } from '../../domain/verification/entities/CameraVerification';
import type {
  CameraVisionPayload,
  ICameraVisionPort,
} from '../../ports/verification/ICameraVisionPort';

interface CameraCheckResponse {
  readonly verdict?: unknown;
  readonly confidence?: unknown;
  readonly summary?: unknown;
  readonly detectedChanges?: unknown;
  readonly recommendedAction?: unknown;
  readonly frameDiffPercent?: unknown;
}

export interface GeminiCameraVisionAdapterOptions {
  readonly endpoint?: string;
  readonly fetcher?: typeof fetch;
}

export class GeminiCameraVisionAdapter implements ICameraVisionPort {
  private readonly endpoint: string;
  private readonly fetcher: typeof fetch;

  constructor(options: GeminiCameraVisionAdapterOptions = {}) {
    this.endpoint = options.endpoint ?? '/api/ai/camera-check';
    this.fetcher = options.fetcher ?? fetch;
  }

  async analyzeFrames(payload: CameraVisionPayload): Promise<CameraVerification> {
    const response = await this.fetcher(this.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const responseBody: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(this.getHttpError(response.status, responseBody));
    }

    if (!this.isCameraVerification(responseBody)) {
      throw new Error('Camera analysis endpoint returned an invalid response.');
    }
    return {
      verdict: responseBody.verdict,
      confidence: responseBody.confidence,
      summary: responseBody.summary,
      detectedChanges: responseBody.detectedChanges,
      recommendedAction: responseBody.recommendedAction,
      frameDiffPercent: responseBody.frameDiffPercent,
    };
  }

  private isCameraVerification(value: unknown): value is CameraCheckResponse & CameraVerification {
    if (!value || typeof value !== 'object') {
      return false;
    }
    const result = value as CameraCheckResponse;
    return (
      (result.verdict === 'bien' ||
        result.verdict === 'atencion' ||
        result.verdict === 'emergencia') &&
      typeof result.confidence === 'number' &&
      Number.isFinite(result.confidence) &&
      result.confidence >= 0 &&
      result.confidence <= 100 &&
      typeof result.summary === 'string' &&
      Array.isArray(result.detectedChanges) &&
      result.detectedChanges.every((change) => typeof change === 'string') &&
      typeof result.recommendedAction === 'string' &&
      typeof result.frameDiffPercent === 'number' &&
      Number.isFinite(result.frameDiffPercent) &&
      result.frameDiffPercent >= 0 &&
      result.frameDiffPercent <= 100
    );
  }

  private getHttpError(status: number, body: unknown): string {
    if (body && typeof body === 'object' && 'error' in body) {
      const error = body.error;
      if (typeof error === 'string' && error.trim()) {
        const detail = 'detail' in body && typeof body.detail === 'string'
          ? `: ${body.detail}`
          : '';
        return `Camera analysis request failed (${status}): ${error}${detail}`;
      }
    }
    return `Camera analysis request failed with HTTP ${status}.`;
  }
}
