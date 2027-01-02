import {
  applyFamilyProfilePatch,
  applySeniorProfilePatch,
  type FamilyAccount,
  type FamilyProfilePatch,
  type InviteCodeRecord,
  type SeniorProfilePatch,
  type UserAccount,
} from '../../domain/identity/entities/UserAccount';
import { IdentityValidationError } from '../../domain/identity/errors/IdentityDomainError';
import {
  DEFAULT_SENIOR_LINK_CODE,
  DEFAULT_TRUSTED_INVITE_CODE,
  InviteCode,
  type InviteCodeKind,
} from '../../domain/identity/value-objects/InviteCode';
import type {
  IProfileRepositoryPort,
  SaveInviteCodeMetadata,
} from '../../ports/identity/IProfileRepositoryPort';
import type { IStoragePort } from '../../ports/shared/IStoragePort';

const ACCOUNT_STORAGE_KEY = 'taita.identity.currentAccount';
const INVITE_CODES_STORAGE_KEY = 'taita.identity.inviteCodes';
const TUTORIAL_COMPLETED_KEY = 'taita.identity.tutorialCompleted';

export interface ProfileRepositoryAdapterOptions {
  readonly seedDefaultCodes?: boolean;
  readonly now?: () => string;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseUserAccount(raw: unknown): UserAccount | null {
  if (!isPlainRecord(raw)) {
    return null;
  }
  if (
    !isNonEmptyString(raw.id)
    || !isNonEmptyString(raw.name)
    || !isNonEmptyString(raw.phone)
    || !isNonEmptyString(raw.phoneFormatted)
    || raw.phoneVerified !== true
    || !isNonEmptyString(raw.createdAt)
    || !isNonEmptyString(raw.updatedAt)
  ) {
    return null;
  }

  if (raw.role === 'senior') {
    if (
      !isNonEmptyString(raw.neighborhood)
      || !isNonEmptyString(raw.familyLinkCode)
      || !InviteCode.isValid(raw.familyLinkCode, 'family_link')
    ) {
      return null;
    }
    return raw as unknown as UserAccount;
  }

  if (raw.role === 'family') {
    if (
      !isNonEmptyString(raw.relationship)
      || !isNonEmptyString(raw.trustedInviteCode)
      || !InviteCode.isValid(raw.trustedInviteCode, 'trusted_invite')
      || !isPlainRecord(raw.seniorProfile)
      || !isNonEmptyString(raw.seniorProfile.seniorId)
      || !isNonEmptyString(raw.seniorProfile.name)
      || !isNonEmptyString(raw.seniorProfile.neighborhood)
      || !isNonEmptyString(raw.seniorProfile.familyLinkCode)
      || !InviteCode.isValid(raw.seniorProfile.familyLinkCode, 'family_link')
    ) {
      return null;
    }
    return raw as unknown as UserAccount;
  }

  if (raw.role === 'trusted') {
    if (
      !isNonEmptyString(raw.relation)
      || typeof raw.distanceMeters !== 'number'
      || !Number.isInteger(raw.distanceMeters)
      || raw.distanceMeters < 1
      || raw.distanceMeters > 5000
      || !isNonEmptyString(raw.linkedInviteCode)
      || !InviteCode.isValid(raw.linkedInviteCode, 'trusted_invite')
    ) {
      return null;
    }
    return raw as unknown as UserAccount;
  }

  return null;
}

function parseInviteRecords(raw: unknown): InviteCodeRecord[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }

  const validated: InviteCodeRecord[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) {
      continue;
    }
    if (
      isNonEmptyString(item.code)
      && (item.kind === 'family_link' || item.kind === 'trusted_invite')
      && InviteCode.isValid(item.code, item.kind)
      && typeof item.active === 'boolean'
      && isNonEmptyString(item.createdAt)
    ) {
      validated.push({
        code: item.code,
        kind: item.kind,
        active: item.active,
        createdAt: item.createdAt,
        createdByUserId: isNonEmptyString(item.createdByUserId)
          ? item.createdByUserId
          : undefined,
        invalidatedAt: isNonEmptyString(item.invalidatedAt)
          ? item.invalidatedAt
          : undefined,
      });
    }
  }
  return validated;
}

export class ProfileRepositoryAdapter implements IProfileRepositoryPort {
  private readonly seedDefaultCodes: boolean;
  private readonly now: () => string;

  constructor(
    private readonly storage: IStoragePort,
    options: ProfileRepositoryAdapterOptions = {},
  ) {
    // Fail-closed por defecto: solo sembrar códigos de demo si se habilita explícitamente.
    this.seedDefaultCodes = options.seedDefaultCodes ?? false;
    this.now = options.now ?? (() => new Date().toISOString());
  }

  async saveAccount(account: UserAccount): Promise<void> {
    await this.storage.set(ACCOUNT_STORAGE_KEY, account);
  }

  async getCurrentAccount(): Promise<UserAccount | null> {
    try {
      const stored = await this.storage.get<unknown>(ACCOUNT_STORAGE_KEY);
      if (stored === null) {
        return null;
      }
      return parseUserAccount(stored);
    } catch {
      return null;
    }
  }

  async clearSession(): Promise<void> {
    await this.storage.remove(ACCOUNT_STORAGE_KEY);
  }

  async updateSeniorProfile(patch: SeniorProfilePatch): Promise<UserAccount> {
    const current = await this.getCurrentAccount();
    if (!current) {
      throw new IdentityValidationError(
        'ACCOUNT_NOT_FOUND',
        'No hay una cuenta activa para actualizar el perfil.',
      );
    }

    const updated = applySeniorProfilePatch(current, patch, this.now());
    await this.saveAccount(updated.account);
    return updated.account;
  }

  async updateFamilyProfile(patch: FamilyProfilePatch): Promise<FamilyAccount> {
    const current = await this.getCurrentAccount();
    if (!current) {
      throw new IdentityValidationError(
        'ACCOUNT_NOT_FOUND',
        'No hay una cuenta activa para actualizar el perfil familiar.',
      );
    }
    if (current.role !== 'family') {
      throw new IdentityValidationError(
        'INVALID_ACCOUNT_DATA',
        'La cuenta activa no corresponde al perfil familiar.',
      );
    }

    const updated = applyFamilyProfilePatch(current, patch, this.now());
    await this.saveAccount(updated);
    return updated;
  }

  async saveInviteCode(
    code: InviteCode,
    metadata: SaveInviteCodeMetadata = {},
  ): Promise<void> {
    const records = await this.ensureInviteRecords();
    const existing = records.find((entry) => entry.code === code.value);

    if (existing) {
      if (!existing.active) {
        throw new IdentityValidationError(
          'INVALID_INVITE_CODE',
          'Este código ya fue revocado y no puede reactivarse.',
        );
      }
      if (existing.kind !== code.kind) {
        throw new IdentityValidationError(
          'INVALID_INVITE_CODE',
          'El código no corresponde al tipo esperado.',
        );
      }
      if (
        code.kind === 'trusted_invite'
        && existing.createdByUserId
        && metadata.createdByUserId
        && existing.createdByUserId !== metadata.createdByUserId
      ) {
        throw new IdentityValidationError(
          'INVALID_INVITE_CODE',
          'Este código pertenece a otro usuario familiar.',
        );
      }
      // Mantener registro existente y su creador original sin sobrescribirlo.
      return;
    }

    const nextRecord: InviteCodeRecord = {
      code: code.value,
      kind: code.kind,
      active: true,
      createdAt: this.now(),
      createdByUserId: metadata.createdByUserId,
    };

    records.push(nextRecord);
    await this.storage.set(INVITE_CODES_STORAGE_KEY, records);
  }

  async validateInviteCode(code: InviteCode): Promise<boolean> {
    const records = await this.ensureInviteRecords();
    return records.some(
      (entry) => entry.code === code.value && entry.kind === code.kind && entry.active,
    );
  }

  async invalidateInviteCode(code: InviteCode): Promise<void> {
    const records = await this.ensureInviteRecords();
    const now = this.now();
    let changed = false;

    const updated = records.map((entry) => {
      if (entry.code === code.value && entry.active) {
        changed = true;
        return {
          ...entry,
          active: false,
          invalidatedAt: now,
        };
      }
      return entry;
    });

    if (changed) {
      await this.storage.set(INVITE_CODES_STORAGE_KEY, updated);
    }
  }

  async getActiveInviteCode(kind: InviteCodeKind): Promise<InviteCode | null> {
    const records = await this.ensureInviteRecords();
    for (let index = records.length - 1; index >= 0; index -= 1) {
      const entry = records[index];
      if (entry.kind === kind && entry.active) {
        return InviteCode.create(entry.code, kind);
      }
    }
    return null;
  }

  async listInviteCodes(kind?: InviteCodeKind): Promise<readonly InviteCodeRecord[]> {
    const records = await this.ensureInviteRecords();
    if (!kind) {
      return [...records];
    }
    return records.filter((entry) => entry.kind === kind);
  }

  async isTutorialCompleted(): Promise<boolean> {
    try {
      const value = await this.storage.get<unknown>(TUTORIAL_COMPLETED_KEY);
      return value === true;
    } catch {
      return false;
    }
  }

  async setTutorialCompleted(completed: boolean): Promise<void> {
    await this.storage.set(TUTORIAL_COMPLETED_KEY, completed);
  }

  private async ensureInviteRecords(): Promise<InviteCodeRecord[]> {
    let existingRaw: unknown = null;
    try {
      existingRaw = await this.storage.get<unknown>(INVITE_CODES_STORAGE_KEY);
    } catch {
      existingRaw = null;
    }

    if (existingRaw !== null) {
      const parsed = parseInviteRecords(existingRaw);
      if (parsed !== null) {
        return parsed;
      }
      // Si el almacén fue corrompido con tipo no-array, devolver lista vacía sin explotar.
      return [];
    }

    if (!this.seedDefaultCodes) {
      return [];
    }

    const now = this.now();
    const seeded: InviteCodeRecord[] = [
      {
        code: DEFAULT_SENIOR_LINK_CODE,
        kind: 'family_link',
        active: true,
        createdAt: now,
        createdByUserId: 'seed-demo',
      },
      {
        code: DEFAULT_TRUSTED_INVITE_CODE,
        kind: 'trusted_invite',
        active: true,
        createdAt: now,
        createdByUserId: 'seed-demo',
      },
    ];

    await this.storage.set(INVITE_CODES_STORAGE_KEY, seeded);
    return seeded;
  }
}
