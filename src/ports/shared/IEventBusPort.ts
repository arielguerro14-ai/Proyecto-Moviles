import type { DomainEvent } from '../../domain/shared/events';

export type EventHandler<TEvent extends DomainEvent> = (
  event: TEvent,
) => void | Promise<void>;

export interface IEventBusPort {
  publish(event: DomainEvent): Promise<void>;

  subscribe<TType extends DomainEvent['type']>(
    type: TType,
    handler: EventHandler<Extract<DomainEvent, { type: TType }>>,
  ): () => void;
}
