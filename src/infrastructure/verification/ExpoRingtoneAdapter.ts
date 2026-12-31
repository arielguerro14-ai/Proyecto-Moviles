import { Audio } from 'expo-av';
import type { IRingtonePort } from '../../ports/verification/IRingtonePort';

export class ExpoRingtoneAdapter implements IRingtonePort {
  private sound: Audio.Sound | null = null;

  constructor(private readonly ringtoneSource: number | { readonly uri: string }) {}

  async startRingtone(): Promise<void> {
    if (this.sound) {
      return;
    }

    const { sound } = await Audio.Sound.createAsync(this.ringtoneSource, {
      shouldPlay: true,
      isLooping: true,
      volume: 1,
    });
    this.sound = sound;
  }

  async stopRingtone(): Promise<void> {
    const sound = this.sound;
    if (!sound) {
      return;
    }

    this.sound = null;
    await sound.stopAsync();
    await sound.unloadAsync();
  }
}
