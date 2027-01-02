import type { IdentityDomainEvent } from '../../domain/identity/events/IdentityDomainEvent';
import type {
  IdentityEventHandler,
  IIdentityEventPublisherPort,
} from '../../ports/identity/IIdentityEventPublisherPort';
import type { IEventBusPort } from '../../ports/shared/IEventBusPort';

type RegisteredIdentityHandler = IdentityEventHandler<IdentityDomainEvent>;

function isIdentityEventType<TType extends IdentityDomainEvent['type']>(
  event: IdentityDomainEvent,
  type: TType,
): event is Extract<IdentityDomainEvent, { type: TType }> {
  return event.type === type;
}

/**
 * Bus de eventos de identidad: despacha eventos propios (como InvitationCodeRegenerated)
 * y reenvía los eventos compartidos (UserRegistered, SeniorProfileUpdated) al IEventBusPort global.
 */
export class IdentityEventBusAdapter implements IIdentityEventPublisherPort {
  private readonly handlers = new Map<
    IdentityDomainEvent['type'],
    Set<RegisteredIdentityHandler>
  >();

  constructor(private readonly sharedEventBus?: IEventBusPort) {}

  subscribe<TType extends IdentityDomainEvent['type']>(
    type: TType,
    handler: IdentityEventHandler<Extract<IdentityDomainEvent, { type: TType }>>,
  ): () => void {
    let handlersForType = this.handlers.get(type);
    if (!handlersForType) {
      handlersForType = new Set<RegisteredIdentityHandler>();
      this.handlers.set(type, handlersForType);
    }

    const registeredHandler: RegisteredIdentityHandler = (event) => {
      if (isIdentityEventType(event, type)) {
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

  async publish(event: IdentityDomainEvent): Promise<void> {
    const handlersForType = this.handlers.get(event.type);
    if (handlersForType) {
      await Promise.all(
        Array.from(handlersForType, (handler) => handler(event)),
      );
    }

    if (this.sharedEventBus && event.type !== 'InvitationCodeRegenerated') {
      await this.sharedEventBus.publish(event);
    }
  }
}

