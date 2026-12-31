import type { IEventBusPort } from '../../ports/shared/IEventBusPort';
import type { RiskLevel } from '../../domain/verification/value-objects/RiskLevel';
import { getRiskPolicy } from '../../domain/verification/value-objects/RiskLevel';
import type { RunAutoCheckSchedulerUseCase } from './RunAutoCheckSchedulerUseCase';
import {
  resolveUseCaseRuntime,
  type ResolvedUseCaseRuntime,
  type UseCaseRuntime,
} from './runtime';

export interface ChangeRiskPolicyInput {
  readonly policyId: string;
  readonly updatedBy: string;
  readonly riskLevel: RiskLevel;
}

export class ChangeRiskPolicyUseCase {
  private readonly runtime: ResolvedUseCaseRuntime;

  constructor(
    private readonly scheduler: RunAutoCheckSchedulerUseCase,
    private readonly eventBus: IEventBusPort,
    runtime: UseCaseRuntime = {},
  ) {
    this.runtime = resolveUseCaseRuntime(runtime);
  }

  async execute(input: ChangeRiskPolicyInput): Promise<void> {
    const policy = getRiskPolicy(input.riskLevel);
    await this.scheduler.changeRiskLevel(input.riskLevel);
    await this.eventBus.publish({
      type: 'RiskPolicyUpdated',
      eventId: this.runtime.createId(),
      occurredAt: this.runtime.now(),
      policyId: input.policyId,
      updatedBy: input.updatedBy,
      riskLevel: input.riskLevel,
      inactivityThresholdG: policy.inactivityThresholdG,
      autoAlertIntervalMinutes: policy.autoAlertIntervalMinutes,
      gracePeriodMinutes: policy.gracePeriodMinutes,
    });
  }
}
