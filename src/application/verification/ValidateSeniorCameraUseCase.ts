import type { CameraVerification } from '../../domain/verification/entities/CameraVerification';
import type { WellbeingMedia } from '../../domain/verification/entities/WellbeingRequest';
import type { RiskLevel } from '../../domain/verification/value-objects/RiskLevel';
import type { ICameraVisionPort } from '../../ports/verification/ICameraVisionPort';
import type { IVideoCallPort } from '../../ports/verification/IVideoCallPort';

export type ValidateSeniorCameraResult =
  | Readonly<{ ok: true; analysis: CameraVerification }>
  | Readonly<{ ok: false; error: string; fallbackStarted: boolean }>;

export class ValidateSeniorCameraUseCase {
  constructor(
    private readonly cameraVision: ICameraVisionPort,
    private readonly videoCall: IVideoCallPort,
  ) {}

  async execute(input: {
    readonly media: WellbeingMedia;
    readonly riskLevel: RiskLevel;
  }): Promise<ValidateSeniorCameraResult> {
    const { frameA, frameB, frameDiffPercent } = input.media;
    if (
      !frameA ||
      !frameB ||
      frameDiffPercent === null ||
      !Number.isFinite(frameDiffPercent) ||
      frameDiffPercent < 0 ||
      frameDiffPercent > 100
    ) {
      return this.failWithCall(
        'No se pudo analizar la cámara: faltan fotogramas válidos o el cambio entre ellos no es válido.',
      );
    }

    try {
      const analysis = await this.cameraVision.analyzeFrames({
        frameA,
        frameB,
        frameDiffPercent,
        riskLevel: input.riskLevel,
      });
      return { ok: true, analysis };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return this.failWithCall(`Falló el análisis de IA de la cámara: ${detail}`);
    }
  }

  private async failWithCall(message: string): Promise<ValidateSeniorCameraResult> {
    try {
      await this.videoCall.startCall();
      return { ok: false, error: `${message} Se inició una videollamada de respaldo.`, fallbackStarted: true };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        error: `${message} También falló el inicio de la videollamada de respaldo: ${detail}`,
        fallbackStarted: false,
      };
    }
  }
}
