import type { IdentityDomainEvent } from '../../domain/identity/events/IdentityDomainEvent';

export type IdentityEventHandler<TEvent extends IdentityDomainEvent> = (
  event: TEvent,
) => void | Promise<void>;

export interface IIdentityEventPublisherPort {
  publish(event: IdentityDomainEvent): Promise<void>;

  subscribe<TType extends IdentityDomainEvent['type']>(
    type: TType,
    handler: IdentityEventHandler<Extract<IdentityDomainEvent, { type: TType }>>,
  ): () => void;
}

