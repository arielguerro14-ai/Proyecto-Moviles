export type IdentityErrorCode =
  | 'INVALID_PHONE_NUMBER'
  | 'INVALID_OTP_CODE'
  | 'OTP_NOT_REQUESTED'
  | 'OTP_EXPIRED'
  | 'OTP_MAX_ATTEMPTS'
  | 'OTP_COOLDOWN'
  | 'PHONE_NOT_VERIFIED'
  | 'INVALID_INVITE_CODE'
  | 'INVITE_CODE_EXHAUSTED'
  | 'INVITE_CODE_UNAUTHORIZED'
  | 'INVALID_ACCOUNT_DATA'
  | 'ACCOUNT_NOT_FOUND';

export class IdentityDomainError extends Error {
  constructor(
    readonly code: IdentityErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'IdentityDomainError';
  }
}

export class IdentityValidationError extends IdentityDomainError {
  constructor(code: IdentityErrorCode, message: string) {
    super(code, message);
    this.name = 'IdentityValidationError';
  }
}

export class IdentityAuthorizationError extends IdentityDomainError {
  constructor(code: IdentityErrorCode, message: string) {
    super(code, message);
    this.name = 'IdentityAuthorizationError';
  }
}

