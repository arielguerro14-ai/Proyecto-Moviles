import type { AlertKind, EmergencyStatus, UserRole } from './roles';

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
      readonly kind: 'sos_manual';
    })
  | (DomainEventBase & {
      readonly type: 'RiskPolicyUpdated';
      readonly policyId: string;
      readonly updatedBy: string;
      readonly inactivityThresholdMinutes: number;
      readonly countdownSeconds: number;
    })
  | (DomainEventBase & {
      readonly type: 'AutoWellbeingAlertFired';
      readonly seniorId: string;
      readonly alertId: string;
      readonly kind: 'inactivity';
      readonly firedAt: string;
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
