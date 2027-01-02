import type {
  FamilyAccount,
  FamilyProfilePatch,
  InviteCodeRecord,
  SeniorProfilePatch,
  UserAccount,
} from '../../domain/identity/entities/UserAccount';
import type { InviteCode, InviteCodeKind } from '../../domain/identity/value-objects/InviteCode';

export interface SaveInviteCodeMetadata {
  readonly createdByUserId?: string;
}

export interface IProfileRepositoryPort {
  saveAccount(account: UserAccount): Promise<void>;
  getCurrentAccount(): Promise<UserAccount | null>;
  clearSession(): Promise<void>;
  updateSeniorProfile(patch: SeniorProfilePatch): Promise<UserAccount>;
  updateFamilyProfile(patch: FamilyProfilePatch): Promise<FamilyAccount>;
  saveInviteCode(code: InviteCode, metadata?: SaveInviteCodeMetadata): Promise<void>;
  validateInviteCode(code: InviteCode): Promise<boolean>;
  invalidateInviteCode(code: InviteCode): Promise<void>;
  getActiveInviteCode(kind: InviteCodeKind): Promise<InviteCode | null>;
  listInviteCodes(kind?: InviteCodeKind): Promise<readonly InviteCodeRecord[]>;
  isTutorialCompleted(): Promise<boolean>;
  setTutorialCompleted(completed: boolean): Promise<void>;
}

