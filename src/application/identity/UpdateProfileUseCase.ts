import {
  applyFamilyProfilePatch,
  applySeniorProfilePatch,
  type FamilyAccount,
  type TrustedAccount,
  type UserAccount,
} from '../../domain/identity/entities/UserAccount';
import { IdentityValidationError } from '../../domain/identity/errors/IdentityDomainError';
import { PhoneNumber } from '../../domain/identity/value-objects/PhoneNumber';
import type { IProfileRepositoryPort } from '../../ports/identity/IProfileRepositoryPort';
import type { IEventBusPort } from '../../ports/shared/IEventBusPort';
import type { OtpVerificationRegistry } from './OtpVerificationRegistry';
import {
  resolveIdentityRuntime,
  type IdentityUseCaseRuntime,
  type ResolvedIdentityRuntime,
} from './runtime';

export interface UpdateProfileInput {
  readonly name?: string;
  readonly phone?: string;
  readonly neighborhood?: string;
  readonly relationship?: string;
  readonly seniorName?: string;
  readonly seniorNeighborhood?: string;
  readonly seniorPhone?: string;
}

export interface UpdateProfileResult {
  readonly account: UserAccount;
  readonly updatedSeniorFields: readonly string[];
}

export class UpdateProfileUseCase {
  private readonly runtime: ResolvedIdentityRuntime;

  constructor(
    private readonly profileRepository: IProfileRepositoryPort,
    private readonly otpRegistry: OtpVerificationRegistry,
    private readonly eventBus: IEventBusPort,
    runtime: IdentityUseCaseRuntime = {},
  ) {
    this.runtime = resolveIdentityRuntime(runtime);
  }

  async execute(input: UpdateProfileInput): Promise<UpdateProfileResult> {
    const current = await this.profileRepository.getCurrentAccount();
    if (!current) {
      throw new IdentityValidationError(
        'ACCOUNT_NOT_FOUND',
        'No existe una sesión activa para editar el perfil.',
      );
    }

    const nowMs = this.runtime.nowMs();
    let phoneToConsume: PhoneNumber | null = null;
    if (input.phone !== undefined) {
      const nextPhone = PhoneNumber.create(input.phone);
      if (nextPhone.value !== current.phone) {
        if (!this.otpRegistry.isPhoneVerified(nextPhone, nowMs)) {
          throw new IdentityValidationError(
            'PHONE_NOT_VERIFIED',
            'Verifica el nuevo número celular con SMS antes de guardar el cambio.',
          );
        }
        phoneToConsume = nextPhone;
      }
    }

    const now = this.runtime.now();
    let nextAccount: UserAccount;
    let seniorId = current.id;
    let updatedSeniorFields: readonly string[] = [];

    if (current.role === 'senior') {
      const seniorApplied = applySeniorProfilePatch(
        current,
        {
          name: input.name,
          neighborhood: input.neighborhood,
          phone: input.phone,
          updatedAt: now,
        },
        now,
      );
      nextAccount = seniorApplied.account;
      seniorId = seniorApplied.seniorId;
      updatedSeniorFields = seniorApplied.updatedFields;
    } else if (current.role === 'family') {
      const seniorNamePatch = input.seniorName;
      const seniorNeighborhoodPatch = input.seniorNeighborhood ?? input.neighborhood;
      const seniorPhonePatch = input.seniorPhone;

      const familyApplied: FamilyAccount = applyFamilyProfilePatch(
        current,
        {
          name: input.name,
          relationship: input.relationship,
          phone: input.phone,
          seniorName: seniorNamePatch,
          seniorNeighborhood: seniorNeighborhoodPatch,
          updatedAt: now,
        },
        now,
      );

      const hasSeniorUpdates =
        seniorNamePatch !== undefined
        || seniorNeighborhoodPatch !== undefined
        || seniorPhonePatch !== undefined;

      if (hasSeniorUpdates) {
        const seniorApplied = applySeniorProfilePatch(
          familyApplied,
          {
            name: seniorNamePatch,
            neighborhood: seniorNeighborhoodPatch,
            phone: seniorPhonePatch,
            updatedAt: now,
          },
          now,
        );
        // Compute updated fields relative to original senior profile, not intermediate familyApplied.
        const diffFromOriginal = applySeniorProfilePatch(
          current,
          {
            name: seniorNamePatch,
            neighborhood: seniorNeighborhoodPatch,
            phone: seniorPhonePatch,
            updatedAt: now,
          },
          now,
        );
        nextAccount = seniorApplied.account;
        seniorId = diffFromOriginal.seniorId;
        updatedSeniorFields = diffFromOriginal.updatedFields;
      } else {
        nextAccount = familyApplied;
      }
    } else {
      const trimmedName = input.name !== undefined ? input.name.trim() : current.name;
      if (trimmedName.length < 2 || trimmedName.length > 120) {
        throw new IdentityValidationError(
          'INVALID_ACCOUNT_DATA',
          'El nombre debe tener entre 2 y 120 caracteres.',
        );
      }
      if (/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/.test(trimmedName)) {
        throw new IdentityValidationError(
          'INVALID_ACCOUNT_DATA',
          'El nombre contiene caracteres no permitidos.',
        );
      }

      const parsedPhone = input.phone !== undefined
        ? PhoneNumber.create(input.phone)
        : null;

      const updatedTrusted: TrustedAccount = {
        ...current,
        name: trimmedName,
        phone: parsedPhone ? parsedPhone.value : current.phone,
        phoneFormatted: parsedPhone ? parsedPhone.formatted : current.phoneFormatted,
        updatedAt: now,
      };
      nextAccount = updatedTrusted;
    }

    await this.profileRepository.saveAccount(nextAccount);

    if (phoneToConsume) {
      this.otpRegistry.consumeVerification(phoneToConsume);
    }

    if (updatedSeniorFields.length > 0) {
      await this.eventBus.publish({
        type: 'SeniorProfileUpdated',
        eventId: this.runtime.createId(),
        occurredAt: now,
        seniorId,
        updatedFields: updatedSeniorFields,
      });
    }

    return {
      account: nextAccount,
      updatedSeniorFields,
    };
  }
}
