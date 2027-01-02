import { IdentityValidationError } from '../errors/IdentityDomainError';

export type InviteCodeKind = 'family_link' | 'trusted_invite';
export type InviteCodePrefix = 'TAITA' | 'CONF';

export const DEFAULT_SENIOR_LINK_CODE = 'TAITA-7842';
export const DEFAULT_TRUSTED_INVITE_CODE = 'CONF-3910';

const INVITE_CODE_RE = /^(TAITA|CONF)-([A-Z0-9]{4})$/;
const TOTAL_NUMERIC_COMBINATIONS = 10_000;

function prefixForKind(kind: InviteCodeKind): InviteCodePrefix {
  return kind === 'family_link' ? 'TAITA' : 'CONF';
}

function kindForPrefix(prefix: InviteCodePrefix): InviteCodeKind {
  return prefix === 'TAITA' ? 'family_link' : 'trusted_invite';
}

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
 * Código de vinculación familiar (TAITA-XXXX) o de invitación de confianza (CONF-XXXX).
 */
export class InviteCode {
  private constructor(
    readonly value: string,
    readonly kind: InviteCodeKind,
    readonly prefix: InviteCodePrefix,
    readonly suffix: string,
  ) {}

  static create(raw: string, expectedKind?: InviteCodeKind): InviteCode {
    if (typeof raw !== 'string') {
      throw new IdentityValidationError(
        'INVALID_INVITE_CODE',
        'El código de invitación debe ser un texto válido.',
      );
    }

    if (raw.length > 32) {
      throw new IdentityValidationError(
        'INVALID_INVITE_CODE',
        'El código de invitación excede la longitud permitida.',
      );
    }

    const normalized = raw.trim().toUpperCase();
    const match = INVITE_CODE_RE.exec(normalized);
    if (!match) {
      const hint = expectedKind === 'family_link'
        ? 'TAITA-7842'
        : expectedKind === 'trusted_invite'
          ? 'CONF-3910'
          : 'TAITA-XXXX o CONF-XXXX';
      throw new IdentityValidationError(
        'INVALID_INVITE_CODE',
        `Formato de código inválido. Usa el formato ${hint}.`,
      );
    }

    const prefix = match[1] as InviteCodePrefix;
    const suffix = match[2];
    const kind = kindForPrefix(prefix);

    if (expectedKind && kind !== expectedKind) {
      const expectedPrefix = prefixForKind(expectedKind);
      throw new IdentityValidationError(
        'INVALID_INVITE_CODE',
        `Este flujo requiere un código ${expectedPrefix}-XXXX.`,
      );
    }

    return new InviteCode(normalized, kind, prefix, suffix);
  }

  static isValid(raw: string, expectedKind?: InviteCodeKind): boolean {
    try {
      InviteCode.create(raw, expectedKind);
      return true;
    } catch {
      return false;
    }
  }

  static generateUnique(
    kind: InviteCodeKind,
    existingCodes: Iterable<string> = [],
    randomFn: () => number = defaultSecureRandomFraction,
  ): InviteCode {
    const existingSet = new Set<string>();
    for (const code of existingCodes) {
      existingSet.add(code.trim().toUpperCase());
    }

    const prefix = prefixForKind(kind);
    const sample = randomFn();
    if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
      throw new RangeError('InviteCode random generator must return a value in [0, 1).');
    }

    for (let attempt = 0; attempt < 32; attempt += 1) {
      const value = attempt === 0 ? sample : randomFn();
      if (!Number.isFinite(value) || value < 0 || value >= 1) {
        throw new RangeError('InviteCode random generator must return a value in [0, 1).');
      }
      const digits = String(Math.floor(value * TOTAL_NUMERIC_COMBINATIONS)).padStart(4, '0');
      const candidate = `${prefix}-${digits}`;
      if (!existingSet.has(candidate)) {
        return new InviteCode(candidate, kind, prefix, digits);
      }
    }

    const startOffset = Math.floor(sample * TOTAL_NUMERIC_COMBINATIONS);
    for (let step = 0; step < TOTAL_NUMERIC_COMBINATIONS; step += 1) {
      const numeric = (startOffset + step) % TOTAL_NUMERIC_COMBINATIONS;
      const digits = String(numeric).padStart(4, '0');
      const candidate = `${prefix}-${digits}`;
      if (!existingSet.has(candidate)) {
        return new InviteCode(candidate, kind, prefix, digits);
      }
    }

    throw new IdentityValidationError(
      'INVITE_CODE_EXHAUSTED',
      `No quedan códigos ${prefix}-XXXX disponibles sin repetir.`,
    );
  }

  equals(other: InviteCode): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return this.value;
  }
}

