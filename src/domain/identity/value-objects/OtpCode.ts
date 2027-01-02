import { IdentityValidationError } from '../errors/IdentityDomainError';
import type { PhoneNumber } from './PhoneNumber';

export const OTP_DIGIT_LENGTH = 4;
export const DEFAULT_OTP_TTL_MS = 5 * 60 * 1000;
export const DEFAULT_MAX_OTP_ATTEMPTS = 5;
export const DEFAULT_OTP_RESEND_COOLDOWN_MS = 30 * 1000;

const OTP_RE = /^\d{4}$/;

function defaultSecureRandomFraction(): number {
  const cryptoObj = (globalThis as {
    crypto?: { getRandomValues?: (array: Uint32Array) => Uint32Array };
  }).crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const buffer = new Uint32Array(1);
    cryptoObj.getRandomValues(buffer);
    return buffer[0] / 4_294_967_296;
  }
  return Math.random();
}

/**
 * Código OTP numérico de 4 dígitos para verificación por SMS.
 */
export class OtpCode {
  private constructor(readonly value: string) {}

  static create(raw: string): OtpCode {
    if (typeof raw !== 'string') {
      throw new IdentityValidationError(
        'INVALID_OTP_CODE',
        'El código SMS debe ser una cadena de 4 dígitos.',
      );
    }

    if (raw.length > 16) {
      throw new IdentityValidationError(
        'INVALID_OTP_CODE',
        'El código SMS debe tener exactamente 4 dígitos numéricos.',
      );
    }

    const trimmed = raw.trim();
    if (!OTP_RE.test(trimmed)) {
      throw new IdentityValidationError(
        'INVALID_OTP_CODE',
        'El código SMS debe tener exactamente 4 dígitos numéricos.',
      );
    }

    return new OtpCode(trimmed);
  }

  static isValid(raw: string): boolean {
    try {
      OtpCode.create(raw);
      return true;
    } catch {
      return false;
    }
  }

  static generate(randomFn: () => number = defaultSecureRandomFraction): OtpCode {
    const sample = randomFn();
    if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
      throw new RangeError('OTP random generator must return a value in [0, 1).');
    }
    const numeric = Math.floor(sample * 10_000);
    return new OtpCode(String(numeric).padStart(OTP_DIGIT_LENGTH, '0'));
  }

  matches(candidate: OtpCode | string): boolean {
    const candidateValue = candidate instanceof OtpCode
      ? candidate.value
      : typeof candidate === 'string'
        ? candidate.trim()
        : '';
    if (candidateValue.length !== this.value.length) {
      return false;
    }

    let diff = 0;
    for (let index = 0; index < this.value.length; index += 1) {
      diff |= this.value.charCodeAt(index) ^ candidateValue.charCodeAt(index);
    }
    return diff === 0;
  }

  equals(other: OtpCode): boolean {
    return this.matches(other);
  }

  toString(): string {
    return this.value;
  }
}

export interface IssueOtpChallengeParams {
  readonly phone: PhoneNumber;
  readonly issuedAtMs: number;
  readonly ttlMs?: number;
  readonly cooldownMs?: number;
  readonly maxAttempts?: number;
  readonly expectedCode?: OtpCode;
}

export interface OtpChallengeState {
  readonly phone: string;
  readonly issuedAtMs: number;
  readonly expiresAtMs: number;
  readonly resendAvailableAtMs: number;
  readonly attempts: number;
  readonly maxAttempts: number;
  readonly verifiedAtMs: number | null;
  readonly expectedCode?: OtpCode;
}

export interface OtpAttemptResult {
  readonly challenge: OtpChallenge;
  readonly verified: boolean;
}

/**
 * Modela la vigencia, el enfriamiento entre reenvíos, consumo único e intentos de un desafío OTP.
 */
export class OtpChallenge {
  readonly phone: string;
  readonly issuedAtMs: number;
  readonly expiresAtMs: number;
  readonly resendAvailableAtMs: number;
  readonly attempts: number;
  readonly maxAttempts: number;
  readonly verifiedAtMs: number | null;
  readonly expectedCode?: OtpCode;

  private constructor(state: OtpChallengeState) {
    this.phone = state.phone;
    this.issuedAtMs = state.issuedAtMs;
    this.expiresAtMs = state.expiresAtMs;
    this.resendAvailableAtMs = state.resendAvailableAtMs;
    this.attempts = state.attempts;
    this.maxAttempts = state.maxAttempts;
    this.verifiedAtMs = state.verifiedAtMs;
    this.expectedCode = state.expectedCode;
  }

  static issue(params: IssueOtpChallengeParams): OtpChallenge {
    const ttlMs = params.ttlMs ?? DEFAULT_OTP_TTL_MS;
    const cooldownMs = params.cooldownMs ?? DEFAULT_OTP_RESEND_COOLDOWN_MS;
    const maxAttempts = params.maxAttempts ?? DEFAULT_MAX_OTP_ATTEMPTS;

    if (!Number.isFinite(params.issuedAtMs) || params.issuedAtMs < 0) {
      throw new RangeError('OTP issuedAtMs must be a finite non-negative timestamp.');
    }
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
      throw new RangeError('OTP TTL must be a positive finite number.');
    }
    if (!Number.isFinite(cooldownMs) || cooldownMs < 0) {
      throw new RangeError('OTP cooldown must be a non-negative finite number.');
    }
    if (!Number.isInteger(maxAttempts) || maxAttempts <= 0) {
      throw new RangeError('OTP maxAttempts must be a positive integer.');
    }

    return new OtpChallenge({
      phone: params.phone.value,
      issuedAtMs: params.issuedAtMs,
      expiresAtMs: params.issuedAtMs + ttlMs,
      resendAvailableAtMs: params.issuedAtMs + cooldownMs,
      attempts: 0,
      maxAttempts,
      verifiedAtMs: null,
      expectedCode: params.expectedCode,
    });
  }

  isExpired(nowMs: number): boolean {
    if (!Number.isFinite(nowMs)) {
      return true;
    }
    return nowMs >= this.expiresAtMs;
  }

  canResend(nowMs: number): boolean {
    if (!Number.isFinite(nowMs)) {
      return false;
    }
    return nowMs >= this.resendAvailableAtMs;
  }

  remainingCooldownSeconds(nowMs: number): number {
    if (!Number.isFinite(nowMs)) {
      return Math.ceil((this.resendAvailableAtMs - this.issuedAtMs) / 1000);
    }
    return Math.max(0, Math.ceil((this.resendAvailableAtMs - nowMs) / 1000));
  }

  get remainingAttempts(): number {
    return Math.max(0, this.maxAttempts - this.attempts);
  }

  get isExhausted(): boolean {
    return this.attempts >= this.maxAttempts;
  }

  get isVerified(): boolean {
    return this.verifiedAtMs !== null;
  }

  assertCanVerify(nowMs: number): void {
    if (this.isVerified) {
      throw new IdentityValidationError(
        'OTP_EXPIRED',
        'Este código SMS ya fue utilizado. Solicita un nuevo código.',
      );
    }

    if (this.isExpired(nowMs)) {
      throw new IdentityValidationError(
        'OTP_EXPIRED',
        'El código SMS expiró. Solicita un código nuevo.',
      );
    }

    if (this.isExhausted) {
      throw new IdentityValidationError(
        'OTP_MAX_ATTEMPTS',
        'Alcanzaste el límite de intentos permitidos. Solicita un nuevo código SMS.',
      );
    }
  }

  recordVerificationResult(matched: boolean, nowMs: number): OtpAttemptResult {
    this.assertCanVerify(nowMs);

    if (matched) {
      return {
        verified: true,
        challenge: new OtpChallenge({
          phone: this.phone,
          issuedAtMs: this.issuedAtMs,
          expiresAtMs: this.expiresAtMs,
          resendAvailableAtMs: this.resendAvailableAtMs,
          attempts: this.attempts,
          maxAttempts: this.maxAttempts,
          verifiedAtMs: nowMs,
          expectedCode: this.expectedCode,
        }),
      };
    }

    return {
      verified: false,
      challenge: new OtpChallenge({
        phone: this.phone,
        issuedAtMs: this.issuedAtMs,
        expiresAtMs: this.expiresAtMs,
        resendAvailableAtMs: this.resendAvailableAtMs,
        attempts: this.attempts + 1,
        maxAttempts: this.maxAttempts,
        verifiedAtMs: null,
        expectedCode: this.expectedCode,
      }),
    };
  }

  verifyAttempt(candidate: OtpCode, nowMs: number): OtpAttemptResult {
    this.assertCanVerify(nowMs);
    if (!this.expectedCode) {
      throw new Error('Cannot verify locally without an expected OTP code.');
    }

    return this.recordVerificationResult(this.expectedCode.matches(candidate), nowMs);
  }
}
