export {
  IdentityAuthorizationError,
  IdentityDomainError,
  IdentityValidationError,
  type IdentityErrorCode,
} from './errors/IdentityDomainError';
export { PhoneNumber } from './value-objects/PhoneNumber';
export {
  DEFAULT_MAX_OTP_ATTEMPTS,
  DEFAULT_OTP_RESEND_COOLDOWN_MS,
  DEFAULT_OTP_TTL_MS,
  OTP_DIGIT_LENGTH,
  OtpChallenge,
  OtpCode,
  type IssueOtpChallengeParams,
  type OtpAttemptResult,
  type OtpChallengeState,
} from './value-objects/OtpCode';
export {
  DEFAULT_SENIOR_LINK_CODE,
  DEFAULT_TRUSTED_INVITE_CODE,
  InviteCode,
  type InviteCodeKind,
  type InviteCodePrefix,
} from './value-objects/InviteCode';
export {
  applyFamilyProfilePatch,
  applySeniorProfilePatch,
  createFamilyAccount,
  createSeniorAccount,
  createTrustedAccount,
  type AppliedSeniorProfilePatch,
  type CreateFamilyAccountParams,
  type CreateSeniorAccountParams,
  type CreateTrustedAccountParams,
  type FamilyAccount,
  type FamilyProfilePatch,
  type InviteCodeRecord,
  type SeniorAccount,
  type SeniorLinkedProfile,
  type SeniorProfilePatch,
  type TrustedAccount,
  type UserAccount,
} from './entities/UserAccount';
export type {
  IdentityDomainEvent,
  InvitationCodeRegeneratedEvent,
  SharedIdentityDomainEvent,
} from './events/IdentityDomainEvent';

