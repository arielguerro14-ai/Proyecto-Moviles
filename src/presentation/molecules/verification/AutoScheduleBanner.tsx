import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { getRiskPolicy, type RiskLevel } from '../../../domain/verification/value-objects/RiskLevel';
import { colors, spacing } from '../../theme/tokens';
import { AppButton } from '../../atoms/base/AppButton';
import { AppCard } from '../../atoms/base/AppCard';
import { AppText } from '../../atoms/base/AppText';
import { CountdownTimer } from '../../atoms/verification/CountdownTimer';
import { RiskPill } from '../../atoms/verification/RiskPill';

export interface AutoScheduleBannerProps {
  readonly riskLevel: RiskLevel;
  readonly nextCheckSeconds: number;
  readonly paused: boolean;
  readonly busy?: boolean;
  readonly hasPendingRequest?: boolean;
  readonly onToggle: () => void;
  readonly onTriggerNow: () => void;
}

export function AutoScheduleBanner({
  busy = false,
  hasPendingRequest = false,
  nextCheckSeconds,
  onToggle,
  onTriggerNow,
  paused,
  riskLevel,
}: AutoScheduleBannerProps) {
  const intervalMinutes = getRiskPolicy(riskLevel).autoAlertIntervalMinutes;
  const [displaySeconds, setDisplaySeconds] = useState(nextCheckSeconds);

  useEffect(() => {
    setDisplaySeconds(nextCheckSeconds);
  }, [nextCheckSeconds]);

  useEffect(() => {
    if (paused) {
      return;
    }

    const interval = setInterval(() => {
      setDisplaySeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [paused]);

  return (
    <AppCard accessibilityLabel="Programación de verificaciones automáticas">
      <View style={styles.heading}>
        <AppText accessibilityRole="header" variant="subtitle">
          Verificación automática
        </AppText>
        <RiskPill level={riskLevel} />
      </View>
      <AppText style={styles.muted}>
        {paused ? 'Pausada' : `Auto cada ${intervalMinutes} min`}
      </AppText>
      <CountdownTimer
        label={paused ? 'Tiempo restante al pausar' : 'Próxima revisión'}
        seconds={displaySeconds}
      />
      <View style={styles.actions}>
        <AppButton disabled={busy} onPress={onToggle} variant="secondary">
          {paused ? 'Reanudar' : 'Pausar'}
        </AppButton>
        <AppButton disabled={busy || paused || hasPendingRequest} onPress={onTriggerNow}>
          Probar ciclo
        </AppButton>
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  muted: {
    color: colors.textMuted,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
