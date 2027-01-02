import { OtpCode } from '../../domain/identity/value-objects/OtpCode';
import type { PhoneNumber } from '../../domain/identity/value-objects/PhoneNumber';
import type { ISmsOtpPort } from '../../ports/identity/ISmsOtpPort';

export const DEFAULT_DEMO_OTP_CODE = '4821';

/**
 * Adaptador SMS en memoria para pruebas y demostración sin proveedor externo.
 */
export class MockSmsOtpAdapter implements ISmsOtpPort {
  readonly demoCodeHint: string;
  private readonly expectedCode: OtpCode;
  private readonly pendingByPhone = new Map<string, OtpCode>();

  constructor(demoCode: string = DEFAULT_DEMO_OTP_CODE) {
    this.expectedCode = OtpCode.create(demoCode);
    this.demoCodeHint = this.expectedCode.value;
  }

  async sendCode(phone: PhoneNumber): Promise<void> {
    this.pendingByPhone.set(phone.value, this.expectedCode);
  }

  async verifyCode(phone: PhoneNumber, code: OtpCode): Promise<boolean> {
    const pending = this.pendingByPhone.get(phone.value);
    if (!pending) {
      return false;
    }

    const matched = pending.matches(code);
    if (matched) {
      this.pendingByPhone.delete(phone.value);
    }
    return matched;
  }

  hasPendingCode(phone: PhoneNumber): boolean {
    return this.pendingByPhone.has(phone.value);
  }
}

