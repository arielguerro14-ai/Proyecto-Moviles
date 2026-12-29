import type { DomainEvent } from '../../domain/shared/events';
import type { EventHandler, IEventBusPort } from '../../ports/shared/IEventBusPort';

type RegisteredHandler = EventHandler<DomainEvent>;

function isEventType<TType extends DomainEvent['type']>(
  event: DomainEvent,
  type: TType,
): event is Extract<DomainEvent, { type: TType }> {
  return event.type === type;
}

export class InMemoryEventBus implements IEventBusPort {
  private readonly handlers = new Map<DomainEvent['type'], Set<RegisteredHandler>>();

  subscribe<TType extends DomainEvent['type']>(
    type: TType,
    handler: EventHandler<Extract<DomainEvent, { type: TType }>>,
  ): () => void {
    let handlersForType = this.handlers.get(type);
    if (!handlersForType) {
      handlersForType = new Set<RegisteredHandler>();
      this.handlers.set(type, handlersForType);
    }

    const registeredHandler: RegisteredHandler = (event) => {
      if (isEventType(event, type)) {
        return handler(event);
      }
    };
    handlersForType.add(registeredHandler);

    return () => {
      handlersForType?.delete(registeredHandler);
      if (handlersForType?.size === 0) {
        this.handlers.delete(type);
      }
    };
  }

  async publish(event: DomainEvent): Promise<void> {
    const handlersForType = this.handlers.get(event.type);
    if (!handlersForType) {
      return;
    }

    await Promise.all(
      Array.from(handlersForType, (handler) => handler(event)),
    );
  }
}
