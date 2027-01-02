import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '../../atoms/base/AppButton';
import { AppCard } from '../../atoms/base/AppCard';
import { AppText } from '../../atoms/base/AppText';
import { TutorialStepDots } from '../../molecules/identity/TutorialStepDots';
import { colors, fontSizes, fonts, spacing } from '../../theme/tokens';

export interface TutorialStepItem {
  readonly stepNumber: string;
  readonly title: string;
  readonly subtitle: string;
  readonly description: string;
}

export const TUTORIAL_STEPS: readonly TutorialStepItem[] = [
  {
    stepNumber: '01',
    title: 'Sensores del teléfono',
    subtitle: 'Protección continua sin hardware adicional',
    description:
      'TAITA aprovecha los 7 sensores nativos del celular (acelerómetro, giroscopio, barómetro, GPS, luz ambiental, proximidad y nivel dB sin grabar voz) para detectar caídas o inactividad.',
  },
  {
    stepNumber: '02',
    title: 'Círculo privado',
    subtitle: 'Solo personas elegidas por la familia',
    description:
      'En lugar de abrir datos a desconocidos, la familia invita únicamente a vecinos o parientes de confianza mediante un código privado CONF-XXXX.',
  },
  {
    stepNumber: '03',
    title: 'Privacidad y ECU-911',
    subtitle: 'Ficha médica protegida hasta una alerta',
    description:
      'En días normales tu círculo solo ve el estado general. La ficha médica y ubicación exacta se desbloquean únicamente durante una emergencia activa o alerta al ECU-911.',
  },
  {
    stepNumber: '04',
    title: 'Sin falsas alarmas',
    subtitle: 'Confirmación amable antes de escalar',
    description:
      'Si el teléfono detecta quietud prolongada o ausencia de respuesta, pregunta primero al adulto mayor con una pre-alerta amable y adapta la frecuencia al nivel de riesgo.',
  },
];

export interface WelcomeTutorialProps {
  readonly initialStep?: number;
  readonly busy?: boolean;
  readonly onComplete: () => void | Promise<void>;
  readonly onSkip?: () => void | Promise<void>;
}

export function WelcomeTutorial({
  busy = false,
  initialStep = 0,
  onComplete,
  onSkip,
}: WelcomeTutorialProps) {
  const maxIndex = TUTORIAL_STEPS.length - 1;
  const [stepIndex, setStepIndex] = useState(() =>
    Math.min(Math.max(0, initialStep), maxIndex),
  );

  const step = TUTORIAL_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === maxIndex;

  function handleBack(): void {
    if (!isFirst) {
      setStepIndex((prev) => prev - 1);
    }
  }

  function handleNext(): void {
    if (!isLast) {
      setStepIndex((prev) => prev + 1);
      return;
    }
    void onComplete();
  }

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <AppText accessibilityRole="header" style={styles.brand} variant="subtitle">
          TAITA
        </AppText>
        <AppButton
          disabled={busy}
          onPress={() => void (onSkip ? onSkip() : onComplete())}
          variant="secondary"
        >
          Omitir
        </AppButton>
      </View>

      <TutorialStepDots
        currentStep={stepIndex}
        onSelectStep={busy ? undefined : setStepIndex}
        totalSteps={TUTORIAL_STEPS.length}
      />

      <AppCard style={styles.stepCard}>
        <View style={styles.stepBadge}>
          <AppText style={styles.stepNumber} variant="mono">
            {step.stepNumber}
          </AppText>
        </View>
        <AppText accessibilityRole="header" variant="title">
          {step.title}
        </AppText>
        <AppText style={styles.stepSubtitle} variant="subtitle">
          {step.subtitle}
        </AppText>
        <AppText style={styles.description}>{step.description}</AppText>
      </AppCard>

      <View style={styles.navRow}>
        {!isFirst ? (
          <AppButton
            disabled={busy}
            onPress={handleBack}
            seniorFriendly
            style={styles.navButton}
            variant="secondary"
          >
            Anterior
          </AppButton>
        ) : null}

        <AppButton
          loading={busy}
          onPress={handleNext}
          seniorFriendly
          style={styles.navButton}
          variant="primary"
        >
          {isLast ? 'Comenzar registro' : 'Siguiente'}
        </AppButton>
      </View>
    </View>
  );
}

export const WelcomeTutorialOrganism = WelcomeTutorial;

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  brand: {
    color: colors.primary,
    letterSpacing: 1,
  },
  stepCard: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  stepBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 8,
    backgroundColor: `${colors.primary}14`,
  },
  stepNumber: {
    color: colors.primary,
    fontFamily: fonts.mono,
    fontSize: fontSizes.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  stepSubtitle: {
    color: colors.text,
  },
  description: {
    color: colors.textMuted,
    lineHeight: 24,
  },
  navRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  navButton: {
    flexGrow: 1,
  },
});

