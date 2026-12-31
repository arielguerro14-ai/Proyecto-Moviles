import { StyleSheet, View } from 'react-native';
import type { RiskLevel } from '../../../domain/verification/value-objects/RiskLevel';
import { colors, spacing } from '../../theme/tokens';
import { AppButton } from '../../atoms/base/AppButton';
import { AppText } from '../../atoms/base/AppText';

const levels: readonly RiskLevel[] = ['bajo', 'medio', 'alto'];

const labels: Record<RiskLevel, string> = {
  bajo: 'Bajo',
  medio: 'Medio',
  alto: 'Alto',
};

export interface RiskLevelSelectorProps {
  readonly value: RiskLevel;
  readonly disabled?: boolean;
  readonly onChange: (level: RiskLevel) => void;
}

export function RiskLevelSelector({ disabled = false, onChange, value }: RiskLevelSelectorProps) {
  return (
    <View>
      <AppText accessibilityRole="header" style={styles.heading} variant="subtitle">
        Nivel de riesgo
      </AppText>
      <View accessibilityRole="radiogroup" style={styles.segmented}>
        {levels.map((level) => (
          <AppButton
            key={level}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === level, disabled }}
            disabled={disabled}
            onPress={() => onChange(level)}
            style={styles.segment}
            variant={value === level ? 'primary' : 'secondary'}
          >
            {labels[level]}
          </AppButton>
        ))}
      </View>
      <AppText style={styles.note} variant="caption">
        Cambiar el nivel reinicia el tiempo de la próxima revisión.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    marginBottom: spacing.sm,
  },
  segmented: {
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: 14,
    backgroundColor: colors.background,
  },
  segment: {
    flex: 1,
    paddingHorizontal: spacing.sm,
  },
  note: {
    marginTop: spacing.xs,
    color: colors.textMuted,
  },
});
