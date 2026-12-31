import { StyleSheet, View } from 'react-native';
import type { RiskLevel } from '../../../domain/verification/value-objects/RiskLevel';
import { colors, spacing } from '../../theme/tokens';
import { AppText } from '../base/AppText';

const riskLabels: Record<RiskLevel, string> = {
  bajo: 'Riesgo bajo',
  medio: 'Riesgo medio',
  alto: 'Riesgo alto',
};

const riskColors: Record<RiskLevel, string> = {
  bajo: colors.success,
  medio: colors.warning,
  alto: colors.danger,
};

export interface RiskPillProps {
  readonly level: RiskLevel;
}

export function RiskPill({ level }: RiskPillProps) {
  const color = riskColors[level];

  return (
    <View
      accessibilityLabel={riskLabels[level]}
      accessibilityRole="text"
      style={[styles.pill, { borderColor: color, backgroundColor: `${color}18` }]}
    >
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText style={{ color }} variant="caption">{riskLabels[level]}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderRadius: 999,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
