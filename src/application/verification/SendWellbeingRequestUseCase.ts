import type { WellbeingRequest } from '../../domain/verification/entities/WellbeingRequest';
import type { WellbeingRequestKind } from '../../domain/verification/value-objects/RiskLevel';
import type { IEventBusPort } from '../../ports/shared/IEventBusPort';
import type { IWellbeingRequestRepository } from '../../ports/verification/IWellbeingRequestRepository';
import type { RunAutoCheckSchedulerUseCase } from './RunAutoCheckSchedulerUseCase';
import {
  resolveUseCaseRuntime,
  type ResolvedUseCaseRuntime,
  type UseCaseRuntime,
} from './runtime';

export interface SendWellbeingRequestInput {
  readonly seniorId: string;
  readonly kind: WellbeingRequestKind;
  readonly messagePrompt: string;
}

export class SendWellbeingRequestUseCase {
  private readonly runtime: ResolvedUseCaseRuntime;

  constructor(
    private readonly requests: IWellbeingRequestRepository,
    private readonly scheduler: RunAutoCheckSchedulerUseCase,
    private readonly eventBus: IEventBusPort,
    runtime: UseCaseRuntime = {},
  ) {
    this.runtime = resolveUseCaseRuntime(runtime);
  }

  async execute(input: SendWellbeingRequestInput): Promise<WellbeingRequest> {
    if (!input.messagePrompt.trim()) {
      throw new TypeError('The wellbeing request message cannot be empty.');
    }
    if (await this.requests.findPendingBySeniorId(input.seniorId)) {
      throw new Error(`A wellbeing request is already pending for ${input.seniorId}.`);
    }

    const request: WellbeingRequest = {
      id: this.runtime.createId(),
      status: 'pending',
      kind: input.kind,
      origin: 'manual',
      riskLevel: this.scheduler.currentRiskLevel,
      escalatedOnTimeout: false,
      messagePrompt: input.messagePrompt.trim(),
      responseType: null,
      responseMessage: null,
      media: null,
      aiAnalysis: null,
      isAnalyzingAi: false,
      aiError: null,
    };
    await this.requests.save(request, input.seniorId);
    await this.scheduler.trackRequest(request, input.seniorId);
    await this.eventBus.publish({
      type: 'WellbeingRequestCreated',
      eventId: this.runtime.createId(),
      occurredAt: this.runtime.now(),
      seniorId: input.seniorId,
      requestId: request.id,
      origin: request.origin,
      kind: request.kind,
    });
    return request;
  }
}
