import type { AlertKind, EmergencyStatus, UserRole } from './roles';
import type { RiskLevel, WellbeingRequestKind } from '../verification/value-objects/RiskLevel';

interface DomainEventBase {
  readonly eventId: string;
  readonly occurredAt: string;
}

export type DomainEvent =
  | (DomainEventBase & {
      readonly type: 'UserRegistered';
      readonly userId: string;
      readonly role: UserRole;
    })
  | (DomainEventBase & {
      readonly type: 'SeniorProfileUpdated';
      readonly seniorId: string;
      readonly updatedFields: readonly string[];
    })
  | (DomainEventBase & {
      readonly type: 'TrustedContactAdded';
      readonly seniorId: string;
      readonly contactId: string;
    })
  | (DomainEventBase & {
      readonly type: 'TrustedContactRemoved';
      readonly seniorId: string;
      readonly contactId: string;
    })
  | (DomainEventBase & {
      readonly type: 'SeniorCheckedIn';
      readonly seniorId: string;
      readonly checkedInAt: string;
      readonly source: 'manual' | 'automatic';
    })
  | (DomainEventBase & {
      readonly type: 'FallDetected';
      readonly seniorId: string;
      readonly detectedAt: string;
      readonly confidence?: number;
      readonly location?: Readonly<{ latitude: number; longitude: number }>;
    })
  | (DomainEventBase & {
      readonly type: 'SOSRequested';
      readonly seniorId: string;
      readonly alertId: string;
      readonly requestedAt: string;
      readonly kind: 'sos_manual' | 'sos_escalation';
    })
  | (DomainEventBase & {
      readonly type: 'RiskPolicyUpdated';
      readonly policyId: string;
      readonly updatedBy: string;
      readonly riskLevel: RiskLevel;
      readonly inactivityThresholdG: number;
      readonly autoAlertIntervalMinutes: number;
      readonly gracePeriodMinutes: number;
    })
  | (DomainEventBase & {
      readonly type: 'AutoWellbeingAlertFired';
      readonly seniorId: string;
      readonly alertId: string;
      readonly kind: 'inactivity';
      readonly firedAt: string;
    })
  | (DomainEventBase & {
      readonly type: 'WellbeingRequestCreated';
      readonly seniorId: string;
      readonly requestId: string;
      readonly origin: 'manual' | 'auto_risk_timer';
      readonly kind: WellbeingRequestKind;
    })
  | (DomainEventBase & {
      readonly type: 'WellbeingRequestResponded';
      readonly seniorId: string;
      readonly requestId: string;
    })
  | (DomainEventBase & {
      readonly type: 'WellbeingRequestEscalated';
      readonly seniorId: string;
      readonly requestId: string;
      readonly riskLevel: RiskLevel;
      readonly action: 'family_notice' | 'video_call' | 'sos_alert';
    })
  | (DomainEventBase & {
      readonly type: 'InactivityCheckStarted';
      readonly seniorId: string;
      readonly checkId: string;
      readonly startedAt: string;
      readonly deadlineAt: string;
    })
  | (DomainEventBase & {
      readonly type: 'InactivityCheckDismissed';
      readonly seniorId: string;
      readonly checkId: string;
      readonly dismissedAt: string;
    })
  | (DomainEventBase & {
      readonly type: 'EmergencyCountdownStarted';
      readonly seniorId: string;
      readonly alertId: string;
      readonly endsAt: string;
      readonly reason: AlertKind;
    })
  | (DomainEventBase & {
      readonly type: 'EmergencyCountdownCancelled';
      readonly seniorId: string;
      readonly alertId: string;
      readonly cancelledAt: string;
    })
  | (DomainEventBase & {
      readonly type: 'EmergencyStatusChanged';
      readonly seniorId: string;
      readonly alertId: string;
      readonly status: EmergencyStatus;
    })
  | (DomainEventBase & {
      readonly type: 'AlertDispatched';
      readonly seniorId: string;
      readonly alertId: string;
      readonly kind: AlertKind;
      readonly recipientIds: readonly string[];
    })
  | (DomainEventBase & {
      readonly type: 'MassAlertTriggered';
      readonly seniorId: string;
      readonly alertId: string;
      readonly triggeredBy: string;
      readonly recipientIds: readonly string[];
    })
  | (DomainEventBase & {
      readonly type: 'AlertAcknowledged';
      readonly seniorId: string;
      readonly alertId: string;
      readonly acknowledgedBy: string;
      readonly acknowledgedAt: string;
    })
  | (DomainEventBase & {
      readonly type: 'RescueConfirmed';
      readonly seniorId: string;
      readonly alertId: string;
      readonly confirmedBy: string;
      readonly confirmedAt: string;
    })
  | (DomainEventBase & {
      readonly type: 'EmergencyResolved';
      readonly seniorId: string;
      readonly alertId: string;
      readonly resolvedBy: string;
      readonly resolvedAt: string;
    });
