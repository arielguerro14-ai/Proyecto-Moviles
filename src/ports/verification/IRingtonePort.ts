export interface IRingtonePort {
  startRingtone(): Promise<void>;
  stopRingtone(): Promise<void>;
}
