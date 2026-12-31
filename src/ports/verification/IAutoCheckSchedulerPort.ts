export interface IAutoCheckSchedulerPort {
  scheduleNextCheck(seconds: number, onElapsed: () => Promise<void>): Promise<void>;
  cancelScheduledCheck(): Promise<void>;
  scheduleBackgroundCheck?(
    seconds: number,
    onElapsed: () => Promise<void>,
  ): Promise<void>;
  cancelBackgroundCheck?(): Promise<void>;
  scheduleGraceTimeout(seconds: number, onElapsed: () => Promise<void>): Promise<void>;
  cancelGraceTimeout(): Promise<void>;
}
