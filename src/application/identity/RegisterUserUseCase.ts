import {
  createFamilyAccount,
  createSeniorAccount,
  createTrustedAccount,
  type InviteCodeRecord,
  type UserAccount,
} from '../../domain/identity/entities/UserAccount';
import { IdentityValidationError } from '../../domain/identity/errors/IdentityDomainError';
import { InviteCode } from '../../domain/identity/value-objects/InviteCode';
import { PhoneNumber } from '../../domain/identity/value-objects/PhoneNumber';
import type { IProfileRepositoryPort } from '../../ports/identity/IProfileRepositoryPort';
import type { IEventBusPort } from '../../ports/shared/IEventBusPort';
import type { OtpVerificationRegistry } from './OtpVerificationRegistry';
import {
  resolveIdentityRuntime,
  type IdentityUseCaseRuntime,
  type ResolvedIdentityRuntime,
} from './runtime';

export interface RegisterSeniorInput {
  readonly role: 'senior';
  readonly name: string;
  readonly phone: string;
  readonly neighborhood: string;
  readonly familyLinkCode?: string;
}

export interface RegisterFamilyInput {
  readonly role: 'family';
  readonly name: string;
  readonly phone: string;
  readonly relationship?: string;
  readonly seniorName: string;
  readonly seniorNeighborhood: string;
  readonly seniorPhone?: string;
  readonly familyLinkCode?: string;
}

export interface RegisterTrustedInput {
  readonly role: 'trusted';
  readonly name: string;
  readonly phone: string;
  readonly relation: string;
  readonly distanceMeters: number;
  readonly inviteCode: string;
}

export type RegisterUserInput =
  | RegisterSeniorInput
  | RegisterFamilyInput
  | RegisterTrustedInput;

function assertInviteNotRevoked(
  code: InviteCode,
  existingRecords: readonly InviteCodeRecord[],
): InviteCodeRecord | undefined {
  const existing = existingRecords.find((record) => record.code === code.value);
  if (existing && !existing.active) {
    throw new IdentityValidationError(
      'INVALID_INVITE_CODE',
      'Este código fue revocado y no puede reutilizarse.',
    );
  }
  return existing;
}

export class RegisterUserUseCase {
  private readonly runtime: ResolvedIdentityRuntime;

  constructor(
    private readonly profileRepository: IProfileRepositoryPort,
    private readonly otpRegistry: OtpVerificationRegistry,
    private readonly eventBus: IEventBusPort,
    runtime: IdentityUseCaseRuntime = {},
  ) {
    this.runtime = resolveIdentityRuntime(runtime);
  }

  async execute(input: RegisterUserInput): Promise<UserAccount> {
    const phone = PhoneNumber.create(input.phone);
    const nowMs = this.runtime.nowMs();
    if (!this.otpRegistry.isPhoneVerified(phone, nowMs)) {
      throw new IdentityValidationError(
        'PHONE_NOT_VERIFIED',
        'Debes verificar tu número celular con el código SMS antes de registrarte.',
      );
    }

    const now = this.runtime.now();
    const userId = this.runtime.createId();
    const existingRecords = await this.profileRepository.listInviteCodes();
    const existingCodes = existingRecords.map((record) => record.code);

    let account: UserAccount;
    const codesToPersist: InviteCode[] = [];

    if (input.role === 'senior') {
      const linkCode = input.familyLinkCode?.trim()
        ? InviteCode.create(input.familyLinkCode, 'family_link')
        : InviteCode.generateUnique('family_link', existingCodes, this.runtime.random);

      const existingLink = assertInviteNotRevoked(linkCode, existingRecords);
      account = createSeniorAccount({
        id: userId,
        name: input.name,
        phone: phone.value,
        phoneVerified: true,
        neighborhood: input.neighborhood,
        familyLinkCode: linkCode.value,
        now,
      });
      if (!existingLink) {
        codesToPersist.push(linkCode);
      }
    } else if (input.role === 'family') {
      const linkCode = input.familyLinkCode?.trim()
        ? InviteCode.create(input.familyLinkCode, 'family_link')
        : InviteCode.generateUnique('family_link', existingCodes, this.runtime.random);

      const existingLink = assertInviteNotRevoked(linkCode, existingRecords);
      const trustedInviteCode = InviteCode.generateUnique(
        'trusted_invite',
        [...existingCodes, linkCode.value],
        this.runtime.random,
      );

      account = createFamilyAccount({
        id: userId,
        name: input.name,
        phone: phone.value,
        phoneVerified: true,
        relationship: input.relationship,
        seniorId: this.runtime.createId(),
        seniorName: input.seniorName,
        seniorNeighborhood: input.seniorNeighborhood,
        seniorPhone: input.seniorPhone,
        familyLinkCode: linkCode.value,
        trustedInviteCode: trustedInviteCode.value,
        now,
      });

      if (!existingLink) {
        codesToPersist.push(linkCode);
      }
      codesToPersist.push(trustedInviteCode);
    } else {
      const inviteCode = InviteCode.create(input.inviteCode, 'trusted_invite');
      const isCodeValid = await this.profileRepository.validateInviteCode(inviteCode);
      if (!isCodeValid) {
        throw new IdentityValidationError(
          'INVALID_INVITE_CODE',
          'El código de invitación no es válido o fue revocado por la familia.',
        );
      }

      account = createTrustedAccount({
        id: userId,
        name: input.name,
        phone: phone.value,
        phoneVerified: true,
        relation: input.relation,
        distanceMeters: input.distanceMeters,
        linkedInviteCode: inviteCode.value,
        now,
      });
    }

    const previousAccount = await this.profileRepository.getCurrentAccount();
    await this.profileRepository.saveAccount(account);

    try {
      for (const code of codesToPersist) {
        await this.profileRepository.saveInviteCode(code, { createdByUserId: account.id });
      }
    } catch (error) {
      if (previousAccount) {
        await this.profileRepository.saveAccount(previousAccount);
      } else {
        await this.profileRepository.clearSession();
      }
      throw error;
    }

    this.otpRegistry.consumeVerification(phone);

    await this.eventBus.publish({
      type: 'UserRegistered',
      eventId: this.runtime.createId(),
      occurredAt: now,
      userId: account.id,
      role: account.role,
    });

    return account;
  }
}
