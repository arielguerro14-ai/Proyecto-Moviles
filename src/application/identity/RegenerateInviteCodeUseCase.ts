import { IdentityAuthorizationError } from '../../domain/identity/errors/IdentityDomainError';
import { InviteCode } from '../../domain/identity/value-objects/InviteCode';
import type { IIdentityEventPublisherPort } from '../../ports/identity/IIdentityEventPublisherPort';
import type { IProfileRepositoryPort } from '../../ports/identity/IProfileRepositoryPort';
import {
  resolveIdentityRuntime,
  type IdentityUseCaseRuntime,
  type ResolvedIdentityRuntime,
} from './runtime';

export interface RegenerateInviteCodeResult {
  readonly previousCode: string | null;
  readonly newCode: string;
  readonly occurredAt: string;
}

export class RegenerateInviteCodeUseCase {
  private readonly runtime: ResolvedIdentityRuntime;

  constructor(
    private readonly profileRepository: IProfileRepositoryPort,
    private readonly eventPublisher: IIdentityEventPublisherPort,
    runtime: IdentityUseCaseRuntime = {},
  ) {
    this.runtime = resolveIdentityRuntime(runtime);
  }

  async execute(): Promise<RegenerateInviteCodeResult> {
    const currentAccount = await this.profileRepository.getCurrentAccount();
    if (!currentAccount || currentAccount.role !== 'family') {
      throw new IdentityAuthorizationError(
        'INVITE_CODE_UNAUTHORIZED',
        'Solo una cuenta familiar autenticada puede renovar el código de confianza.',
      );
    }

    const now = this.runtime.now();
    const existingRecords = await this.profileRepository.listInviteCodes('trusted_invite');
    const previousActiveCodes = existingRecords
      .filter((record) => record.active)
      .map((record) => InviteCode.create(record.code, 'trusted_invite'));

    const previousCodeValue =
      currentAccount.trustedInviteCode
      ?? previousActiveCodes[previousActiveCodes.length - 1]?.value
      ?? null;

    // Generar primero para evitar invalidar códigos si el espacio de códigos estuviera agotado.
    const nextCode = InviteCode.generateUnique(
      'trusted_invite',
      existingRecords.map((record) => record.code),
      this.runtime.random,
    );

    const actorId = currentAccount.id;
    await this.profileRepository.saveInviteCode(nextCode, { createdByUserId: actorId });

    await this.profileRepository.saveAccount({
      ...currentAccount,
      trustedInviteCode: nextCode.value,
      updatedAt: now,
    });

    for (const oldCode of previousActiveCodes) {
      if (oldCode.value !== nextCode.value) {
        await this.profileRepository.invalidateInviteCode(oldCode);
      }
    }

    await this.eventPublisher.publish({
      type: 'InvitationCodeRegenerated',
      eventId: this.runtime.createId(),
      occurredAt: now,
      previousCode: previousCodeValue,
      newCode: nextCode.value,
      regeneratedBy: actorId,
    });

    return {
      previousCode: previousCodeValue,
      newCode: nextCode.value,
      occurredAt: now,
    };
  }
}
