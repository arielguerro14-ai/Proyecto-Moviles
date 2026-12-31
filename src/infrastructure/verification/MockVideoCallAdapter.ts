import type { IVideoCallPort } from '../../ports/verification/IVideoCallPort';

export class MockVideoCallAdapter implements IVideoCallPort {
  connected = false;
  muted = false;
  cameraEnabled = true;

  async startCall(): Promise<void> {
    this.connected = true;
  }

  async answerCall(): Promise<void> {
    this.connected = true;
  }

  async endCall(): Promise<void> {
    this.connected = false;
  }

  async toggleMute(): Promise<void> {
    this.ensureConnected();
    this.muted = !this.muted;
  }

  async toggleCamera(): Promise<void> {
    this.ensureConnected();
    this.cameraEnabled = !this.cameraEnabled;
  }

  private ensureConnected(): void {
    if (!this.connected) {
      throw new Error('Cannot change video call controls while disconnected.');
    }
  }
}
