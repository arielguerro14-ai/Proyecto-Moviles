export type RiskLevel = 'bajo' | 'medio' | 'alto';

export type WellbeingRequestKind = 'photo_video' | 'message_or_media';

export type RiskTimeoutAction =
  | 'notify_family'
  | 'video_call'
  | 'priority_video_call_and_sos';

export interface RiskPolicy {
  readonly inactivityThresholdG: number;
  readonly autoAlertIntervalMinutes: number;
  readonly autoCheckKind: WellbeingRequestKind;
  readonly gracePeriodMinutes: number;
  readonly timeoutAction: RiskTimeoutAction;
}

export const RISK_LEVEL_POLICIES: Readonly<Record<RiskLevel, RiskPolicy>> = {
  bajo: {
    inactivityThresholdG: 2.5,
    autoAlertIntervalMinutes: 240,
    autoCheckKind: 'message_or_media',
    gracePeriodMinutes: 20,
    timeoutAction: 'notify_family',
  },
  medio: {
    inactivityThresholdG: 2.2,
    autoAlertIntervalMinutes: 120,
    autoCheckKind: 'photo_video',
    gracePeriodMinutes: 10,
    timeoutAction: 'video_call',
  },
  alto: {
    inactivityThresholdG: 2.0,
    autoAlertIntervalMinutes: 45,
    autoCheckKind: 'photo_video',
    gracePeriodMinutes: 5,
    timeoutAction: 'priority_video_call_and_sos',
  },
};

export function getRiskPolicy(level: RiskLevel): RiskPolicy {
  return RISK_LEVEL_POLICIES[level];
}

export function buildAutoCheckPrompt(level: RiskLevel, seniorName: string): string {
  const name = seniorName.trim();
  const policy = getRiskPolicy(level);

  if (policy.autoCheckKind === 'message_or_media') {
    return `Hola${name ? ` ${name}` : ''}, queremos confirmar que estás bien. ` +
      'Por favor responde a este mensaje o envía una foto o video breve.';
  }

  return `Hola${name ? ` ${name}` : ''}, queremos confirmar que estás bien. ` +
    'Por favor envía una foto o video breve para verificar tu estado.';
}

export function formatCountdownMmSs(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    throw new RangeError('Countdown seconds must be a finite non-negative number.');
  }

  const totalSeconds = Math.floor(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
}
