export interface IVideoCallPort {
  startCall(): Promise<void>;
  answerCall(): Promise<void>;
  endCall(): Promise<void>;
  toggleMute(): Promise<void>;
  toggleCamera(): Promise<void>;
}
