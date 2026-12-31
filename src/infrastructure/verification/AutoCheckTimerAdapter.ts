import { AppState, Platform, type AppStateStatus } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { IAutoCheckSchedulerPort } from '../../ports/verification/IAutoCheckSchedulerPort';

type TimerKind = 'next' | 'grace' | 'background';

interface TimerEntry {
  readonly kind: TimerKind;
  onElapsed: () => Promise<void>;
  readonly dueAt: number;
  notificationId: string | null;
  timeout: ReturnType<typeof setTimeout> | null;
  completed: boolean;
}

export class AutoCheckTimerAdapter implements IAutoCheckSchedulerPort {
  private readonly entries = new Map<TimerKind, TimerEntry>();
  private readonly notificationKinds = new Map<string, TimerKind>();
  private readonly subscriptions: Array<{ remove(): void }>;
  private appState: AppStateStatus = (AppState.currentState ?? 'active') as AppStateStatus;

  constructor() {
    this.subscriptions = [
      AppState.addEventListener('change', (state) => {
        this.appState = state;
        if (state === 'active') {
          void this.resumeEntries();
        }
      }),
      Notifications.addNotificationReceivedListener((notification) => {
        this.handleNotification(notification.request.identifier);
      }),
      Notifications.addNotificationResponseReceivedListener((response) => {
        this.handleNotification(response.notification.request.identifier);
      }),
    ];
  }

  async initialize(): Promise<void> {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('wellbeing-checks', {
        name: 'Verificaciones de bienestar',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
      });
    }

    let permissions = await Notifications.getPermissionsAsync();
    if (!permissions.granted) {
      permissions = await Notifications.requestPermissionsAsync();
    }
    if (!permissions.granted) {
      throw new Error('Notification permission is required for background check reminders.');
    }
  }

  async scheduleNextCheck(seconds: number, onElapsed: () => Promise<void>): Promise<void> {
    this.validateSeconds(seconds);
    await this.replaceTimer('next', seconds, onElapsed, false);
  }

  async cancelScheduledCheck(): Promise<void> {
    await this.cancelTimer('next');
  }

  async scheduleBackgroundCheck(
    seconds: number,
    onElapsed: () => Promise<void>,
  ): Promise<void> {
    this.validateSeconds(seconds);
    await this.replaceTimer('background', seconds, onElapsed, true);
  }

  async cancelBackgroundCheck(): Promise<void> {
    await this.cancelTimer('background');
  }

  async scheduleGraceTimeout(seconds: number, onElapsed: () => Promise<void>): Promise<void> {
    this.validateSeconds(seconds);
    await this.replaceTimer('grace', seconds, onElapsed, true);
  }

  async cancelGraceTimeout(): Promise<void> {
    await this.cancelTimer('grace');
  }

  dispose(): void {
    this.subscriptions.forEach((subscription) => subscription.remove());
  }

  private async replaceTimer(
    kind: TimerKind,
    seconds: number,
    onElapsed: () => Promise<void>,
    withNotification: boolean,
  ): Promise<void> {
    const dueAt = Date.now() + seconds * 1000;
    const current = this.entries.get(kind);
    if (current && Math.abs(current.dueAt - dueAt) < 1500) {
      current.onElapsed = onElapsed;
      return;
    }

    if (withNotification) {
      await this.ensureNotificationPermission();
    }
    await this.cancelTimer(kind);
    const entry: TimerEntry = {
      kind,
      onElapsed,
      dueAt,
      notificationId: null,
      timeout: null,
      completed: false,
    };

    if (withNotification) {
      entry.notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title: kind === 'grace' ? 'Verificación pendiente' : 'Hora de la verificación',
          body: kind === 'grace'
            ? 'No se ha recibido una respuesta. Abre Taita para continuar con el protocolo.'
            : 'Es hora de confirmar que todo está bien.',
          data: { timerKind: kind },
          sound: 'default',
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(dueAt) },
      });
    }

    this.entries.set(kind, entry);
    if (entry.notificationId) {
      this.notificationKinds.set(entry.notificationId, kind);
    }
    if (this.appState === 'active') {
      entry.timeout = setTimeout(() => {
        void this.complete(entry);
      }, Math.max(0, dueAt - Date.now()));
    }
  }

  private async cancelTimer(kind: TimerKind): Promise<void> {
    const entry = this.entries.get(kind);
    if (!entry) {
      return;
    }
    this.entries.delete(kind);
    if (entry.timeout) {
      clearTimeout(entry.timeout);
    }
    if (entry.notificationId) {
      this.notificationKinds.delete(entry.notificationId);
      await Notifications.cancelScheduledNotificationAsync(entry.notificationId);
    }
  }

  private async ensureNotificationPermission(): Promise<void> {
    const permissions = await Notifications.getPermissionsAsync();
    if (!permissions.granted) {
      throw new Error('Notification permission is required for background check reminders.');
    }
  }

  private handleNotification(identifier: string): void {
    const kind = this.notificationKinds.get(identifier);
    const entry = kind ? this.entries.get(kind) : undefined;
    if (entry) {
      void this.complete(entry);
    }
  }

  private async runExpiredEntries(): Promise<void> {
    const expired = Array.from(this.entries.values())
      .filter((entry) => entry.dueAt <= Date.now());
    await Promise.all(expired.map((entry) => this.complete(entry)));
  }

  private async resumeEntries(): Promise<void> {
    await this.runExpiredEntries();
    for (const entry of this.entries.values()) {
      if (entry.kind === 'next' && !entry.timeout) {
        entry.timeout = setTimeout(() => {
          void this.complete(entry);
        }, Math.max(0, entry.dueAt - Date.now()));
      }
    }
  }

  private async complete(entry: TimerEntry): Promise<void> {
    if (entry.completed || this.entries.get(entry.kind) !== entry) {
      return;
    }
    entry.completed = true;
    this.entries.delete(entry.kind);
    if (entry.timeout) {
      clearTimeout(entry.timeout);
    }
    if (entry.notificationId) {
      this.notificationKinds.delete(entry.notificationId);
      await Notifications.cancelScheduledNotificationAsync(entry.notificationId);
    }
    await entry.onElapsed();
  }

  private validateSeconds(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds <= 0) {
      throw new RangeError('Scheduled timer seconds must be a finite positive number.');
    }
  }
}
