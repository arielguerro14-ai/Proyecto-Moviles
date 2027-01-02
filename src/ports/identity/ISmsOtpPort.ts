import type { OtpCode } from '../../domain/identity/value-objects/OtpCode';
import type { PhoneNumber } from '../../domain/identity/value-objects/PhoneNumber';

export interface ISmsOtpPort {
  readonly demoCodeHint?: string;
  sendCode(phone: PhoneNumber): Promise<void>;
  verifyCode(phone: PhoneNumber, code: OtpCode): Promise<boolean>;
}

