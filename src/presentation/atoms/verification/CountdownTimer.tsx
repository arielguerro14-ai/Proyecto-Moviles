import { StyleSheet } from 'react-native';
import { formatCountdownMmSs } from '../../../domain/verification/value-objects/RiskLevel';
import { colors } from '../../theme/tokens';
import { AppText } from '../base/AppText';

export interface CountdownTimerProps {
  readonly seconds: number;
  readonly label?: string;
}

export function CountdownTimer({ label = 'Siguiente verificación', seconds }: CountdownTimerProps) {
  return (
    <AppText
      accessibilityLabel={`${label}: ${formatCountdownMmSs(seconds)}`}
      accessibilityRole="timer"
      style={styles.timer}
      variant="mono"
    >
      {formatCountdownMmSs(seconds)}
    </AppText>
  );
}

const styles = StyleSheet.create({
  timer: {
    color: colors.text,
    fontSize: 28,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
});
