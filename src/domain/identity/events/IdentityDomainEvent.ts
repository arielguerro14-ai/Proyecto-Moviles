import type { DomainEvent } from '../../shared/events';

export type SharedIdentityDomainEvent = Extract<
  DomainEvent,
  { type: 'UserRegistered' | 'SeniorProfileUpdated' }
>;

export interface InvitationCodeRegeneratedEvent {
  readonly eventId: string;
  readonly occurredAt: string;
  readonly type: 'InvitationCodeRegenerated';
  readonly previousCode: string | null;
  readonly newCode: string;
  readonly regeneratedBy: string;
}

export type IdentityDomainEvent =
  | SharedIdentityDomainEvent
  | InvitationCodeRegeneratedEvent;

