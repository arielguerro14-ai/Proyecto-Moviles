import { IdentityValidationError } from '../errors/IdentityDomainError';

const ALLOWED_RAW_CHARS_RE = /^\+?[\d\s\-().]+$/;
const ECUADOR_MOBILE_E164_RE = /^\+5939\d{8}$/;
const INTERNATIONAL_E164_RE = /^\+[1-9]\d{8,14}$/;
const ECUADOR_LOCAL_ZERO_RE = /^09\d{8}$/;
const ECUADOR_LOCAL_NINE_RE = /^9\d{8}$/;
const ECUADOR_PREFIX_NO_PLUS_RE = /^5930?9\d{8}$/;

function formatPhone(e164: string): string {
  if (e164.startsWith('+593') && e164.length === 13) {
    return `+593 ${e164.slice(4, 6)} ${e164.slice(6, 9)} ${e164.slice(9, 13)}`;
  }

  const digits = e164.slice(1);
  if (digits.length >= 10) {
    return `+${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`;
  }

  return e164;
}

function normalizePhoneInput(raw: string): string {
  if (typeof raw !== 'string') {
    throw new IdentityValidationError(
      'INVALID_PHONE_NUMBER',
      'El número celular debe ser un texto válido.',
    );
  }

  const trimmed = raw.trim();
  if (trimmed.length > 32) {
    throw new IdentityValidationError(
      'INVALID_PHONE_NUMBER',
      'El número celular excede la longitud máxima permitida.',
    );
  }
  if (!trimmed || !ALLOWED_RAW_CHARS_RE.test(trimmed)) {
    throw new IdentityValidationError(
      'INVALID_PHONE_NUMBER',
      'Ingresa solo dígitos y separadores válidos (ej. +593 99 123 4567 o 099 123 4567).',
    );
  }

  const hasLeadingPlus = trimmed.startsWith('+');
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length < 9) {
    throw new IdentityValidationError(
      'INVALID_PHONE_NUMBER',
      'El número celular debe tener al menos 9 dígitos.',
    );
  }

  if (hasLeadingPlus) {
    let normalized = `+${digitsOnly}`;
    if (normalized.startsWith('+5930') && normalized.length === 14) {
      normalized = `+593${normalized.slice(5)}`;
    }
    if (normalized.startsWith('+593')) {
      if (!ECUADOR_MOBILE_E164_RE.test(normalized)) {
        throw new IdentityValidationError(
          'INVALID_PHONE_NUMBER',
          'Número ecuatoriano inválido. Usa formato celular +593 9X XXX XXXX.',
        );
      }
      return normalized;
    }

    if (!INTERNATIONAL_E164_RE.test(normalized)) {
      throw new IdentityValidationError(
        'INVALID_PHONE_NUMBER',
        'El número internacional debe cumplir el formato E.164 (9 a 15 dígitos).',
      );
    }
    return normalized;
  }

  if (ECUADOR_LOCAL_ZERO_RE.test(digitsOnly)) {
    return `+593${digitsOnly.slice(1)}`;
  }

  if (ECUADOR_LOCAL_NINE_RE.test(digitsOnly)) {
    return `+593${digitsOnly}`;
  }

  if (ECUADOR_PREFIX_NO_PLUS_RE.test(digitsOnly)) {
    const subscriber = digitsOnly.startsWith('5930') ? digitsOnly.slice(4) : digitsOnly.slice(3);
    return `+593${subscriber}`;
  }

  throw new IdentityValidationError(
    'INVALID_PHONE_NUMBER',
    'Número celular inválido. Usa 09X XXX XXXX para Ecuador o incluye el prefijo internacional (+).',
  );
}

/**
 * Value object que valida y normaliza números celulares a formato E.164.
 */
export class PhoneNumber {
  private constructor(
    readonly value: string,
    readonly formatted: string,
  ) {}

  static create(raw: string): PhoneNumber {
    const normalized = normalizePhoneInput(raw);
    return new PhoneNumber(normalized, formatPhone(normalized));
  }

  static isValid(raw: string): boolean {
    try {
      PhoneNumber.create(raw);
      return true;
    } catch {
      return false;
    }
  }

  equals(other: PhoneNumber): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return this.value;
  }
}

