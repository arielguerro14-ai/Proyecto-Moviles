import { IdentityValidationError } from '../../domain/identity/errors/IdentityDomainError';
import {
  DEFAULT_MAX_OTP_ATTEMPTS,
  DEFAULT_OTP_RESEND_COOLDOWN_MS,
  DEFAULT_OTP_TTL_MS,
  OtpChallenge,
  type OtpAttemptResult,
} from '../../domain/identity/value-objects/OtpCode';
import type { PhoneNumber } from '../../domain/identity/value-objects/PhoneNumber';

export const DEFAULT_VERIFICATION_GRANT_TTL_MS = 15 * 60 * 1000;

export class OtpCooldownError extends IdentityValidationError {
  constructor(readonly remainingSeconds: number) {
    super(
      'OTP_COOLDOWN',
      `Espera ${remainingSeconds} s antes de solicitar un nuevo código SMS.`,
    );
    this.name = 'OtpCooldownError';
  }
}

export interface OtpVerificationRegistryOptions {
  readonly ttlMs?: number;
  readonly cooldownMs?: number;
  readonly maxAttempts?: number;
  readonly verificationTtlMs?: number;
}

/**
 * Mantiene el estado activo de desafíos OTP, serialización por teléfono y verificaciones vigentes.
 */
export class OtpVerificationRegistry {
  private readonly challenges = new Map<string, OtpChallenge>();
  private readonly verifiedPhones = new Map<string, number>();
  private readonly phoneLocks = new Map<string, Promise<void>>();
  private readonly ttlMs: number;
  private readonly cooldownMs: number;
  private readonly maxAttempts: number;
  private readonly verificationTtlMs: number;

  constructor(options: OtpVerificationRegistryOptions = {}) {
    this.ttlMs = options.ttlMs ?? DEFAULT_OTP_TTL_MS;
    this.cooldownMs = options.cooldownMs ?? DEFAULT_OTP_RESEND_COOLDOWN_MS;
    this.maxAttempts = options.maxAttempts ?? DEFAULT_MAX_OTP_ATTEMPTS;
    this.verificationTtlMs = options.verificationTtlMs ?? DEFAULT_VERIFICATION_GRANT_TTL_MS;
  }

  async withPhoneLock<T>(
    phone: PhoneNumber,
    task: () => Promise<T>,
  ): Promise<T> {
    const previous = this.phoneLocks.get(phone.value) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(
      () => current,
      () => current,
    );
    this.phoneLocks.set(phone.value, chained);

    await previous;
    try {
      return await task();
    } finally {
      release();
      if (this.phoneLocks.get(phone.value) === chained) {
        this.phoneLocks.delete(phone.value);
      }
    }
  }

  assertCanSend(phone: PhoneNumber, nowMs: number): void {
    const existing = this.challenges.get(phone.value);
    if (existing && !existing.canResend(nowMs)) {
      throw new OtpCooldownError(existing.remainingCooldownSeconds(nowMs));
    }
  }

  recordIssued(phone: PhoneNumber, nowMs: number): OtpChallenge {
    this.verifiedPhones.delete(phone.value);
    const challenge = OtpChallenge.issue({
      phone,
      issuedAtMs: nowMs,
      ttlMs: this.ttlMs,
      cooldownMs: this.cooldownMs,
      maxAttempts: this.maxAttempts,
    });
    this.challenges.set(phone.value, challenge);
    return challenge;
  }

  getChallenge(phone: PhoneNumber): OtpChallenge | null {
    return this.challenges.get(phone.value) ?? null;
  }

  assertChallengeCanVerify(phone: PhoneNumber, nowMs: number): OtpChallenge {
    const challenge = this.challenges.get(phone.value);
    if (!challenge) {
      throw new IdentityValidationError(
        'OTP_NOT_REQUESTED',
        'Primero solicita el código SMS para este número.',
      );
    }
    challenge.assertCanVerify(nowMs);
    return challenge;
  }

  recordVerificationResult(
    phone: PhoneNumber,
    matched: boolean,
    nowMs: number,
  ): OtpAttemptResult {
    const challenge = this.assertChallengeCanVerify(phone, nowMs);
    const result = challenge.recordVerificationResult(matched, nowMs);
    this.challenges.set(phone.value, result.challenge);

    if (result.verified) {
      this.verifiedPhones.set(phone.value, nowMs);
    } else {
      this.verifiedPhones.delete(phone.value);
    }

    return result;
  }

  invalidateChallenge(phone: PhoneNumber): void {
    this.challenges.delete(phone.value);
    this.verifiedPhones.delete(phone.value);
  }

  isPhoneVerified(phone: PhoneNumber, nowMs: number = Date.now()): boolean {
    const verifiedAt = this.verifiedPhones.get(phone.value);
    if (verifiedAt === undefined) {
      return false;
    }

    if (!Number.isFinite(nowMs) || nowMs - verifiedAt >= this.verificationTtlMs) {
      this.verifiedPhones.delete(phone.value);
      return false;
    }

    return true;
  }

  clearPhone(phone: PhoneNumber): void {
    this.challenges.delete(phone.value);
    this.verifiedPhones.delete(phone.value);
  }

  consumeVerification(phone: PhoneNumber): void {
    this.clearPhone(phone);
  }

  clearAll(): void {
    this.challenges.clear();
    this.verifiedPhones.clear();
  }
}
