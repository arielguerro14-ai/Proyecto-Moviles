import type { CameraVerificationVerdict } from '../entities/CameraVerification';
import type { WellbeingRequestStatus } from '../entities/WellbeingRequest';
import type { VideoCallStatus } from '../entities/VideoCallSession';
import { getRiskPolicy, type RiskLevel } from '../value-objects/RiskLevel';

export interface RiskEscalationInput {
  readonly requestStatus: WellbeingRequestStatus;
  readonly escalatedOnTimeout: boolean;
  readonly riskLevel: RiskLevel;
  readonly aiVerdict: CameraVerificationVerdict | null;
  readonly gracePeriodElapsed: boolean;
  readonly videoCallStatus: VideoCallStatus;
}

export interface RiskEscalationDecision {
  readonly shouldContinueMonitoring: boolean;
  readonly shouldStartVideoCall: boolean;
  readonly isVideoCallPriority: boolean;
  readonly shouldEscalateSos: boolean;
  readonly shouldNotifyFamily: boolean;
}

export class RiskEscalationDomainService {
  evaluate(input: RiskEscalationInput): RiskEscalationDecision {
    const policy = getRiskPolicy(input.riskLevel);
    const timedOut =
      input.requestStatus === 'pending' &&
      input.gracePeriodElapsed &&
      !input.escalatedOnTimeout;
    const shouldStartCall = input.videoCallStatus === 'idle';
    const decision: RiskEscalationDecision = {
      shouldContinueMonitoring: true,
      shouldStartVideoCall: false,
      isVideoCallPriority: false,
      shouldEscalateSos: false,
      shouldNotifyFamily: false,
    };

    if (input.aiVerdict === 'emergencia') {
      return {
        ...decision,
        shouldContinueMonitoring: false,
        shouldStartVideoCall: shouldStartCall,
        isVideoCallPriority: input.riskLevel === 'alto',
        shouldEscalateSos: true,
      };
    }

    if (
      timedOut &&
      policy.timeoutAction === 'priority_video_call_and_sos'
    ) {
      return {
        ...decision,
        shouldContinueMonitoring: false,
        shouldStartVideoCall: shouldStartCall,
        isVideoCallPriority: true,
        shouldEscalateSos: true,
      };
    }

    if (input.aiVerdict === 'atencion') {
      return {
        ...decision,
        shouldContinueMonitoring: false,
        shouldStartVideoCall: shouldStartCall,
        isVideoCallPriority: input.riskLevel === 'alto',
      };
    }

    if (timedOut) {
      if (policy.timeoutAction === 'video_call') {
        return {
          ...decision,
          shouldContinueMonitoring: false,
          shouldStartVideoCall: shouldStartCall,
        };
      }

      return { ...decision, shouldNotifyFamily: true };
    }

    return decision;
  }
}
