import { IdentityDomainError } from '../../domain/identity/errors/IdentityDomainError';
import { OtpCode } from '../../domain/identity/value-objects/OtpCode';
import { PhoneNumber } from '../../domain/identity/value-objects/PhoneNumber';
import type { ISmsOtpPort } from '../../ports/identity/ISmsOtpPort';
import type { OtpVerificationRegistry } from './OtpVerificationRegistry';
import {
  resolveIdentityRuntime,
  type IdentityUseCaseRuntime,
  type ResolvedIdentityRuntime,
} from './runtime';

export interface VerifySmsOtpInput {
  readonly phone: string;
  readonly code: string;
}

export type OtpVerificationFailureReason =
  | 'incorrect_code'
  | 'expired'
  | 'max_attempts'
  | 'not_requested';

export interface VerifySmsOtpResult {
  readonly verified: boolean;
  readonly normalizedPhone: string;
  readonly formattedPhone: string;
  readonly failureReason?: OtpVerificationFailureReason;
  readonly remainingAttempts: number;
  readonly message: string;
}

function mapFailureResult(
  phone: PhoneNumber,
  error: IdentityDomainError,
): VerifySmsOtpResult | null {
  if (error.code === 'OTP_NOT_REQUESTED') {
    return {
      verified: false,
      normalizedPhone: phone.value,
      formattedPhone: phone.formatted,
      failureReason: 'not_requested',
      remainingAttempts: 0,
      message: error.message,
    };
  }
  if (error.code === 'OTP_EXPIRED') {
    return {
      verified: false,
      normalizedPhone: phone.value,
      formattedPhone: phone.formatted,
      failureReason: 'expired',
      remainingAttempts: 0,
      message: error.message,
    };
  }
  if (error.code === 'OTP_MAX_ATTEMPTS') {
    return {
      verified: false,
      normalizedPhone: phone.value,
      formattedPhone: phone.formatted,
      failureReason: 'max_attempts',
      remainingAttempts: 0,
      message: error.message,
    };
  }
  return null;
}

export class VerifySmsOtpUseCase {
  private readonly runtime: ResolvedIdentityRuntime;

  constructor(
    private readonly smsOtpPort: ISmsOtpPort,
    private readonly otpRegistry: OtpVerificationRegistry,
    runtime: IdentityUseCaseRuntime = {},
  ) {
    this.runtime = resolveIdentityRuntime(runtime);
  }

  async execute(input: VerifySmsOtpInput): Promise<VerifySmsOtpResult> {
    const phone = PhoneNumber.create(input.phone);
    const otpCode = OtpCode.create(input.code);

    return this.otpRegistry.withPhoneLock(phone, async () => {
      try {
        this.otpRegistry.assertChallengeCanVerify(phone, this.runtime.nowMs());
      } catch (error) {
        if (error instanceof IdentityDomainError) {
          const mapped = mapFailureResult(phone, error);
          if (mapped) {
            return mapped;
          }
        }
        throw error;
      }

      let matched = false;
      try {
        matched = await this.smsOtpPort.verifyCode(phone, otpCode);
      } catch (error) {
        if (error instanceof IdentityDomainError) {
          if (error.code === 'OTP_EXPIRED' || error.code === 'OTP_MAX_ATTEMPTS') {
            this.otpRegistry.invalidateChallenge(phone);
          }
          const mapped = mapFailureResult(phone, error);
          if (mapped) {
            return mapped;
          }
        }
        throw error;
      }

      let attemptResult;
      try {
        attemptResult = this.otpRegistry.recordVerificationResult(
          phone,
          matched,
          this.runtime.nowMs(),
        );
      } catch (error) {
        if (error instanceof IdentityDomainError) {
          const mapped = mapFailureResult(phone, error);
          if (mapped) {
            return mapped;
          }
        }
        throw error;
      }

      if (attemptResult.verified) {
        return {
          verified: true,
          normalizedPhone: phone.value,
          formattedPhone: phone.formatted,
          remainingAttempts: attemptResult.challenge.remainingAttempts,
          message: 'Número celular verificado correctamente.',
        };
      }

      const remaining = attemptResult.challenge.remainingAttempts;
      if (remaining === 0) {
        return {
          verified: false,
          normalizedPhone: phone.value,
          formattedPhone: phone.formatted,
          failureReason: 'max_attempts',
          remainingAttempts: 0,
          message: 'Código incorrecto. Alcanzaste el límite de intentos; solicita un nuevo SMS.',
        };
      }

      return {
        verified: false,
        normalizedPhone: phone.value,
        formattedPhone: phone.formatted,
        failureReason: 'incorrect_code',
        remainingAttempts: remaining,
        message: `Código SMS incorrecto. Te quedan ${remaining} intento${remaining === 1 ? '' : 's'}.`,
      };
    });
  }
}
