import type { WellbeingMedia, WellbeingRequest } from '../../domain/verification/entities/WellbeingRequest';
import type { WellbeingResponseType } from '../../domain/verification/entities/WellbeingRequest';
import type { IEventBusPort } from '../../ports/shared/IEventBusPort';
import type { IVideoCallPort } from '../../ports/verification/IVideoCallPort';
import type { IWellbeingRequestRepository } from '../../ports/verification/IWellbeingRequestRepository';
import type { ValidateSeniorCameraUseCase } from './ValidateSeniorCameraUseCase';
import {
  resolveUseCaseRuntime,
  type ResolvedUseCaseRuntime,
  type UseCaseRuntime,
} from './runtime';

export interface RespondWellbeingInput {
  readonly seniorId: string;
  readonly requestId: string;
  readonly responseType: WellbeingResponseType;
  readonly message?: string;
  readonly media?: WellbeingMedia;
}

export class RespondWellbeingUseCase {
  private readonly runtime: ResolvedUseCaseRuntime;

  constructor(
    private readonly requests: IWellbeingRequestRepository,
    private readonly videoCall: IVideoCallPort,
    private readonly eventBus: IEventBusPort,
    private readonly validateCamera?: ValidateSeniorCameraUseCase,
    runtime: UseCaseRuntime = {},
  ) {
    this.runtime = resolveUseCaseRuntime(runtime);
  }

  async execute(input: RespondWellbeingInput): Promise<WellbeingRequest> {
    const request = await this.requests.findPendingBySeniorId(input.seniorId);
    if (!request || request.id !== input.requestId) {
      throw new Error(`No pending wellbeing request exists with id "${input.requestId}".`);
    }
    if (input.responseType === 'message' && !input.message?.trim()) {
      throw new TypeError('A written wellbeing response cannot be empty.');
    }
    if (input.responseType === 'photo_video' && !input.media) {
      throw new TypeError('Photo or video responses must include captured frames.');
    }
    const validateCamera = this.validateCamera;
    if (input.responseType === 'photo_video' && !validateCamera) {
      throw new Error('Camera validation is not configured for photo or video responses.');
    }

    if (input.responseType === 'call') {
      await this.videoCall.startCall();
    }

    let updated: WellbeingRequest = {
      ...request,
      status: 'responded',
      responseType: input.responseType,
      responseMessage: input.responseType === 'message' ? input.message!.trim() : null,
      media: input.responseType === 'photo_video' ? input.media! : null,
      isAnalyzingAi: input.responseType === 'photo_video',
      aiError: null,
    };
    await this.requests.save(updated, input.seniorId);
    await this.eventBus.publish({
      type: 'WellbeingRequestResponded',
      eventId: this.runtime.createId(),
      occurredAt: this.runtime.now(),
      seniorId: input.seniorId,
      requestId: request.id,
    });

    if (input.responseType === 'photo_video') {
      const result = await validateCamera!.execute({
        media: input.media!,
        riskLevel: request.riskLevel,
      });
      updated = result.ok
        ? { ...updated, aiAnalysis: result.analysis, isAnalyzingAi: false }
        : { ...updated, isAnalyzingAi: false, aiError: result.error };
      await this.requests.save(updated, input.seniorId);
    }

    return updated;
  }
}
