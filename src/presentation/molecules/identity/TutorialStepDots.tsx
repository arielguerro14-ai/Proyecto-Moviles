import { Pressable, StyleSheet, View } from 'react-native';
import { colors, fonts, spacing, touchTargets } from '../../theme/tokens';
import { AppText } from '../../atoms/base/AppText';

export interface TutorialStepDotsProps {
  readonly currentStep: number;
  readonly totalSteps: number;
  readonly onSelectStep?: (stepIndex: number) => void;
}

export function TutorialStepDots({
  currentStep,
  onSelectStep,
  totalSteps,
}: TutorialStepDotsProps) {
  const safeTotal = Math.max(1, totalSteps);
  const clampedStep = Math.min(Math.max(0, currentStep), safeTotal - 1);

  return (
    <View style={styles.container}>
      <View
        accessibilityLabel={`Paso ${clampedStep + 1} de ${safeTotal}`}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 1, max: safeTotal, now: clampedStep + 1 }}
        style={styles.dotsRow}
      >
        {Array.from({ length: safeTotal }, (_, index) => {
          const active = index === clampedStep;
          if (onSelectStep) {
            return (
              <Pressable
                key={index}
                accessibilityLabel={`Ir al paso ${index + 1}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => onSelectStep(index)}
                style={styles.dotHitTarget}
              >
                <View style={[styles.dot, active && styles.activeDot]} />
              </Pressable>
            );
          }

          return <View key={index} style={[styles.dot, active && styles.activeDot]} />;
        })}
      </View>

      <AppText style={styles.counter} variant="caption">
        Paso {clampedStep + 1} de {safeTotal}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dotHitTarget: {
    minWidth: touchTargets.general,
    minHeight: touchTargets.general,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.border,
  },
  activeDot: {
    width: 26,
    backgroundColor: colors.primary,
  },
  counter: {
    color: colors.textMuted,
    fontFamily: fonts.mono,
    fontVariant: ['tabular-nums'],
  },
});

