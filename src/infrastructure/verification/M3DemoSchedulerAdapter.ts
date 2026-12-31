import type { IAutoCheckSchedulerPort } from '../../ports/verification/IAutoCheckSchedulerPort';

export class M3DemoSchedulerAdapter implements IAutoCheckSchedulerPort {
  private nextCheckTimer: ReturnType<typeof setTimeout> | null = null;
  private graceTimer: ReturnType<typeof setTimeout> | null = null;
  private graceCallback: (() => Promise<void>) | null = null;

  constructor(private readonly onError: (error: unknown) => void) {}

  async scheduleNextCheck(seconds: number, onElapsed: () => Promise<void>): Promise<void> {
    this.validateSeconds(seconds);
    this.clearNextCheckTimer();
    this.nextCheckTimer = setTimeout(() => {
      this.nextCheckTimer = null;
      void onElapsed().catch(this.onError);
    }, seconds * 1000);
  }

  async cancelScheduledCheck(): Promise<void> {
    this.clearNextCheckTimer();
  }

  async scheduleGraceTimeout(seconds: number, onElapsed: () => Promise<void>): Promise<void> {
    this.validateSeconds(seconds);
    await this.cancelGraceTimeout();
    this.graceCallback = onElapsed;
    this.graceTimer = setTimeout(() => {
      this.graceTimer = null;
      this.graceCallback = null;
      void onElapsed().catch(this.onError);
    }, seconds * 1000);
  }

  async cancelGraceTimeout(): Promise<void> {
    if (this.graceTimer) {
      clearTimeout(this.graceTimer);
      this.graceTimer = null;
    }
    this.graceCallback = null;
  }

  async fireGraceNow(): Promise<void> {
    const callback = this.graceCallback;
    if (!callback) {
      throw new Error('There is no active M3 grace period to expire.');
    }
    await this.cancelGraceTimeout();
    await callback();
  }

  private clearNextCheckTimer(): void {
    if (this.nextCheckTimer) {
      clearTimeout(this.nextCheckTimer);
      this.nextCheckTimer = null;
    }
  }

  private validateSeconds(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds <= 0) {
      throw new RangeError('Scheduled timer seconds must be a finite positive number.');
    }
  }
}
