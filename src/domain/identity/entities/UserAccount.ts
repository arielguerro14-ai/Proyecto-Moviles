import type { UserRole } from '../../shared/roles';
import { IdentityValidationError } from '../errors/IdentityDomainError';
import { InviteCode, type InviteCodeKind } from '../value-objects/InviteCode';
import { PhoneNumber } from '../value-objects/PhoneNumber';

export interface SeniorLinkedProfile {
  readonly seniorId: string;
  readonly name: string;
  readonly neighborhood: string;
  readonly phone?: string;
  readonly familyLinkCode: string;
}

interface BaseUserAccount {
  readonly id: string;
  readonly role: UserRole;
  readonly name: string;
  readonly phone: string;
  readonly phoneFormatted: string;
  readonly phoneVerified: true;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SeniorAccount extends BaseUserAccount {
  readonly role: 'senior';
  readonly neighborhood: string;
  readonly familyLinkCode: string;
}

export interface FamilyAccount extends BaseUserAccount {
  readonly role: 'family';
  readonly relationship: string;
  readonly seniorProfile: SeniorLinkedProfile;
  readonly trustedInviteCode: string;
}

export interface TrustedAccount extends BaseUserAccount {
  readonly role: 'trusted';
  readonly relation: string;
  readonly distanceMeters: number;
  readonly linkedInviteCode: string;
}

export type UserAccount = SeniorAccount | FamilyAccount | TrustedAccount;

export interface InviteCodeRecord {
  readonly code: string;
  readonly kind: InviteCodeKind;
  readonly active: boolean;
  readonly createdAt: string;
  readonly createdByUserId?: string;
  readonly invalidatedAt?: string;
}

export interface SeniorProfilePatch {
  readonly name?: string;
  readonly neighborhood?: string;
  readonly phone?: string;
  readonly updatedAt?: string;
}

export interface FamilyProfilePatch {
  readonly name?: string;
  readonly relationship?: string;
  readonly phone?: string;
  readonly seniorName?: string;
  readonly seniorNeighborhood?: string;
  readonly updatedAt?: string;
}

export interface CreateSeniorAccountParams {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly phoneVerified: boolean;
  readonly neighborhood: string;
  readonly familyLinkCode: string;
  readonly now: string;
}

export interface CreateFamilyAccountParams {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly phoneVerified: boolean;
  readonly relationship?: string;
  readonly seniorId: string;
  readonly seniorName: string;
  readonly seniorNeighborhood: string;
  readonly seniorPhone?: string;
  readonly familyLinkCode: string;
  readonly trustedInviteCode: string;
  readonly now: string;
}

export interface CreateTrustedAccountParams {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly phoneVerified: boolean;
  readonly relation: string;
  readonly distanceMeters: number;
  readonly linkedInviteCode: string;
  readonly now: string;
}

const UNSAFE_TEXT_RE = /[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/;
const MAX_ACCOUNT_TEXT_LENGTH = 120;

function assertNonEmptyField(value: string, fieldLabel: string, minLength = 2): string {
  if (typeof value !== 'string') {
    throw new IdentityValidationError(
      'INVALID_ACCOUNT_DATA',
      `${fieldLabel} debe tener al menos ${minLength} caracteres.`,
    );
  }
  const trimmed = value.trim();
  if (trimmed.length < minLength) {
    throw new IdentityValidationError(
      'INVALID_ACCOUNT_DATA',
      `${fieldLabel} debe tener al menos ${minLength} caracteres.`,
    );
  }
  if (trimmed.length > MAX_ACCOUNT_TEXT_LENGTH) {
    throw new IdentityValidationError(
      'INVALID_ACCOUNT_DATA',
      `${fieldLabel} no puede superar los ${MAX_ACCOUNT_TEXT_LENGTH} caracteres.`,
    );
  }
  if (UNSAFE_TEXT_RE.test(trimmed)) {
    throw new IdentityValidationError(
      'INVALID_ACCOUNT_DATA',
      `${fieldLabel} contiene caracteres no permitidos.`,
    );
  }
  return trimmed;
}

function assertVerifiedPhone(phone: string, phoneVerified: boolean): PhoneNumber {
  if (!phoneVerified) {
    throw new IdentityValidationError(
      'PHONE_NOT_VERIFIED',
      'Debes verificar tu número celular con el código SMS antes de continuar.',
    );
  }
  return PhoneNumber.create(phone);
}

export function createSeniorAccount(params: CreateSeniorAccountParams): SeniorAccount {
  const name = assertNonEmptyField(params.name, 'El nombre');
  const neighborhood = assertNonEmptyField(params.neighborhood, 'El barrio');
  const parsedPhone = assertVerifiedPhone(params.phone, params.phoneVerified);
  const linkCode = InviteCode.create(params.familyLinkCode, 'family_link');

  return {
    id: assertNonEmptyField(params.id, 'El identificador de usuario', 1),
    role: 'senior',
    name,
    phone: parsedPhone.value,
    phoneFormatted: parsedPhone.formatted,
    phoneVerified: true,
    neighborhood,
    familyLinkCode: linkCode.value,
    createdAt: params.now,
    updatedAt: params.now,
  };
}

export function createFamilyAccount(params: CreateFamilyAccountParams): FamilyAccount {
  const name = assertNonEmptyField(params.name, 'El nombre del familiar');
  const seniorName = assertNonEmptyField(params.seniorName, 'El nombre del adulto mayor');
  const seniorNeighborhood = assertNonEmptyField(
    params.seniorNeighborhood,
    'El barrio del adulto mayor',
  );
  const relationship = params.relationship?.trim() || 'Familiar responsable';
  const parsedPhone = assertVerifiedPhone(params.phone, params.phoneVerified);
  const linkCode = InviteCode.create(params.familyLinkCode, 'family_link');
  const trustedInvite = InviteCode.create(params.trustedInviteCode, 'trusted_invite');
  const seniorPhone = params.seniorPhone ? PhoneNumber.create(params.seniorPhone).value : undefined;

  return {
    id: assertNonEmptyField(params.id, 'El identificador de usuario', 1),
    role: 'family',
    name,
    phone: parsedPhone.value,
    phoneFormatted: parsedPhone.formatted,
    phoneVerified: true,
    relationship,
    seniorProfile: {
      seniorId: assertNonEmptyField(params.seniorId, 'El identificador del adulto mayor', 1),
      name: seniorName,
      neighborhood: seniorNeighborhood,
      phone: seniorPhone,
      familyLinkCode: linkCode.value,
    },
    trustedInviteCode: trustedInvite.value,
    createdAt: params.now,
    updatedAt: params.now,
  };
}

export function createTrustedAccount(params: CreateTrustedAccountParams): TrustedAccount {
  const name = assertNonEmptyField(params.name, 'El nombre');
  const relation = assertNonEmptyField(params.relation, 'El vínculo o parentesco');
  const parsedPhone = assertVerifiedPhone(params.phone, params.phoneVerified);
  const inviteCode = InviteCode.create(params.linkedInviteCode, 'trusted_invite');

  if (
    !Number.isFinite(params.distanceMeters)
    || !Number.isInteger(params.distanceMeters)
    || params.distanceMeters < 1
    || params.distanceMeters > 5_000
  ) {
    throw new IdentityValidationError(
      'INVALID_ACCOUNT_DATA',
      'La distancia aproximada debe ser un número entero entre 1 y 5000 metros.',
    );
  }

  return {
    id: assertNonEmptyField(params.id, 'El identificador de usuario', 1),
    role: 'trusted',
    name,
    phone: parsedPhone.value,
    phoneFormatted: parsedPhone.formatted,
    phoneVerified: true,
    relation,
    distanceMeters: params.distanceMeters,
    linkedInviteCode: inviteCode.value,
    createdAt: params.now,
    updatedAt: params.now,
  };
}

export interface AppliedSeniorProfilePatch {
  readonly account: UserAccount;
  readonly seniorId: string;
  readonly updatedFields: readonly string[];
}

export function applySeniorProfilePatch(
  account: UserAccount,
  patch: SeniorProfilePatch,
  now: string,
): AppliedSeniorProfilePatch {
  const updatedFields: string[] = [];

  if (account.role === 'senior') {
    let nextName = account.name;
    let nextNeighborhood = account.neighborhood;
    let nextPhone = account.phone;
    let nextPhoneFormatted = account.phoneFormatted;

    if (patch.name !== undefined) {
      nextName = assertNonEmptyField(patch.name, 'El nombre');
      if (nextName !== account.name) {
        updatedFields.push('name');
      }
    }
    if (patch.neighborhood !== undefined) {
      nextNeighborhood = assertNonEmptyField(patch.neighborhood, 'El barrio');
      if (nextNeighborhood !== account.neighborhood) {
        updatedFields.push('neighborhood');
      }
    }
    if (patch.phone !== undefined) {
      const parsed = PhoneNumber.create(patch.phone);
      nextPhone = parsed.value;
      nextPhoneFormatted = parsed.formatted;
      if (nextPhone !== account.phone) {
        updatedFields.push('phone');
      }
    }

    return {
      seniorId: account.id,
      updatedFields,
      account: {
        ...account,
        name: nextName,
        neighborhood: nextNeighborhood,
        phone: nextPhone,
        phoneFormatted: nextPhoneFormatted,
        updatedAt: patch.updatedAt ?? now,
      },
    };
  }

  if (account.role === 'family') {
    let nextSeniorName = account.seniorProfile.name;
    let nextSeniorNeighborhood = account.seniorProfile.neighborhood;
    let nextSeniorPhone = account.seniorProfile.phone;

    if (patch.name !== undefined) {
      nextSeniorName = assertNonEmptyField(patch.name, 'El nombre del adulto mayor');
      if (nextSeniorName !== account.seniorProfile.name) {
        updatedFields.push('name');
      }
    }
    if (patch.neighborhood !== undefined) {
      nextSeniorNeighborhood = assertNonEmptyField(
        patch.neighborhood,
        'El barrio del adulto mayor',
      );
      if (nextSeniorNeighborhood !== account.seniorProfile.neighborhood) {
        updatedFields.push('neighborhood');
      }
    }
    if (patch.phone !== undefined) {
      nextSeniorPhone = PhoneNumber.create(patch.phone).value;
      if (nextSeniorPhone !== account.seniorProfile.phone) {
        updatedFields.push('phone');
      }
    }

    return {
      seniorId: account.seniorProfile.seniorId,
      updatedFields,
      account: {
        ...account,
        seniorProfile: {
          ...account.seniorProfile,
          name: nextSeniorName,
          neighborhood: nextSeniorNeighborhood,
          phone: nextSeniorPhone,
        },
        updatedAt: patch.updatedAt ?? now,
      },
    };
  }

  throw new IdentityValidationError(
    'INVALID_ACCOUNT_DATA',
    'Solo el adulto mayor o su familiar principal pueden actualizar el perfil del adulto mayor.',
  );
}

export function applyFamilyProfilePatch(
  account: FamilyAccount,
  patch: FamilyProfilePatch,
  now: string,
): FamilyAccount {
  const nextName = patch.name !== undefined
    ? assertNonEmptyField(patch.name, 'El nombre del familiar')
    : account.name;
  const nextRelationship = patch.relationship !== undefined
    ? assertNonEmptyField(patch.relationship, 'El parentesco')
    : account.relationship;

  let nextPhone = account.phone;
  let nextPhoneFormatted = account.phoneFormatted;
  if (patch.phone !== undefined) {
    const parsed = PhoneNumber.create(patch.phone);
    nextPhone = parsed.value;
    nextPhoneFormatted = parsed.formatted;
  }

  const nextSeniorName = patch.seniorName !== undefined
    ? assertNonEmptyField(patch.seniorName, 'El nombre del adulto mayor')
    : account.seniorProfile.name;
  const nextSeniorNeighborhood = patch.seniorNeighborhood !== undefined
    ? assertNonEmptyField(patch.seniorNeighborhood, 'El barrio del adulto mayor')
    : account.seniorProfile.neighborhood;

  return {
    ...account,
    name: nextName,
    relationship: nextRelationship,
    phone: nextPhone,
    phoneFormatted: nextPhoneFormatted,
    seniorProfile: {
      ...account.seniorProfile,
      name: nextSeniorName,
      neighborhood: nextSeniorNeighborhood,
    },
    updatedAt: patch.updatedAt ?? now,
  };
}

