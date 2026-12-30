export interface IAutoCheckSchedulerPort {
  scheduleNextCheck(seconds: number): Promise<void>;
  cancelScheduledCheck(): Promise<void>;
  scheduleGraceTimeout(seconds: number): Promise<void>;
}
