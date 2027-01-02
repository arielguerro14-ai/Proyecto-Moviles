import { PhoneNumber } from '../../domain/identity/value-objects/PhoneNumber';
import type { ISmsOtpPort } from '../../ports/identity/ISmsOtpPort';
import type { OtpVerificationRegistry } from './OtpVerificationRegistry';
import {
  resolveIdentityRuntime,
  type IdentityUseCaseRuntime,
  type ResolvedIdentityRuntime,
} from './runtime';

export interface RequestSmsOtpInput {
  readonly phone: string;
}

export interface RequestSmsOtpResult {
  readonly normalizedPhone: string;
  readonly formattedPhone: string;
  readonly cooldownSeconds: number;
  readonly expiresAt: string;
  readonly demoCodeHint?: string;
}

export class RequestSmsOtpUseCase {
  private readonly runtime: ResolvedIdentityRuntime;

  constructor(
    private readonly smsOtpPort: ISmsOtpPort,
    private readonly otpRegistry: OtpVerificationRegistry,
    runtime: IdentityUseCaseRuntime = {},
  ) {
    this.runtime = resolveIdentityRuntime(runtime);
  }

  async execute(input: RequestSmsOtpInput): Promise<RequestSmsOtpResult> {
    const phone = PhoneNumber.create(input.phone);

    return this.otpRegistry.withPhoneLock(phone, async () => {
      const preCheckMs = this.runtime.nowMs();
      this.otpRegistry.assertCanSend(phone, preCheckMs);

      await this.smsOtpPort.sendCode(phone);
      const issuedMs = this.runtime.nowMs();
      const challenge = this.otpRegistry.recordIssued(phone, issuedMs);

      return {
        normalizedPhone: phone.value,
        formattedPhone: phone.formatted,
        cooldownSeconds: challenge.remainingCooldownSeconds(issuedMs),
        expiresAt: new Date(challenge.expiresAtMs).toISOString(),
        demoCodeHint: this.smsOtpPort.demoCodeHint,
      };
    });
  }
}
