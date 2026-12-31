import { registerGlobals } from '@livekit/react-native';
import { Room } from 'livekit-client';
import type { IVideoCallPort } from '../../ports/verification/IVideoCallPort';

let webRtcGlobalsRegistered = false;

export interface LiveKitCredentials {
  readonly serverUrl: string;
  readonly participantToken: string;
}

export interface LiveKitCredentialsProvider {
  getJoinCredentials(): Promise<LiveKitCredentials>;
}

export class WebRtcVideoCallAdapter implements IVideoCallPort {
  private readonly room: Room;
  private connected = false;
  private muted = false;
  private cameraEnabled = true;

  constructor(
    private readonly credentialsProvider: LiveKitCredentialsProvider,
    room = new Room(),
  ) {
    this.room = room;
  }

  async startCall(): Promise<void> {
    await this.connect();
  }

  async answerCall(): Promise<void> {
    await this.connect();
  }

  async endCall(): Promise<void> {
    if (!this.connected) {
      return;
    }
    await this.room.disconnect();
    this.connected = false;
  }

  async toggleMute(): Promise<void> {
    this.ensureConnected();
    const nextMuted = !this.muted;
    await this.room.localParticipant.setMicrophoneEnabled(!nextMuted);
    this.muted = nextMuted;
  }

  async toggleCamera(): Promise<void> {
    this.ensureConnected();
    const nextCameraEnabled = !this.cameraEnabled;
    await this.room.localParticipant.setCameraEnabled(nextCameraEnabled);
    this.cameraEnabled = nextCameraEnabled;
  }

  private async connect(): Promise<void> {
    if (this.connected) {
      throw new Error('A LiveKit video call is already connected.');
    }
    if (!webRtcGlobalsRegistered) {
      registerGlobals();
      webRtcGlobalsRegistered = true;
    }
    const credentials = await this.credentialsProvider.getJoinCredentials();
    if (!credentials.serverUrl.trim() || !credentials.participantToken.trim()) {
      throw new Error('LiveKit server URL and participant token are required.');
    }

    await this.room.connect(credentials.serverUrl, credentials.participantToken);
    try {
      await this.room.localParticipant.setMicrophoneEnabled(true);
      await this.room.localParticipant.setCameraEnabled(true);
      this.muted = false;
      this.cameraEnabled = true;
      this.connected = true;
    } catch (error) {
      await this.room.disconnect();
      throw error;
    }
  }

  private ensureConnected(): void {
    if (!this.connected) {
      throw new Error('LiveKit video call is not connected.');
    }
  }
}
