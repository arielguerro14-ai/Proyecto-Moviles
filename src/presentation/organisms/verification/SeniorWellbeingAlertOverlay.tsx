import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { WellbeingRequest } from '../../../domain/verification/entities/WellbeingRequest';
import { colors, spacing } from '../../theme/tokens';
import { RiskPill } from '../../atoms/verification/RiskPill';
import { AppButton } from '../../atoms/base/AppButton';
import { AppCard } from '../../atoms/base/AppCard';
import { AppText } from '../../atoms/base/AppText';

export interface SeniorWellbeingAlertOverlayProps {
  readonly request: WellbeingRequest;
  readonly busy?: boolean;
  readonly onTakePhotoOrVideo: () => void | Promise<void>;
  readonly onCallFamily: () => void | Promise<void>;
  readonly onSendMessage: () => void;
}

export function SeniorWellbeingAlertOverlay({
  busy = false,
  onCallFamily,
  onSendMessage,
  onTakePhotoOrVideo,
  request,
}: SeniorWellbeingAlertOverlayProps) {
  const isAutomatic = request.origin === 'auto_risk_timer';
  const [error, setError] = useState<string | null>(null);

  async function runAction(action: () => void | Promise<void>): Promise<void> {
    setError(null);
    try {
      await action();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : String(actionError));
    }
  }

  return (
    <AppCard
      accessibilityLabel={isAutomatic ? 'Revisión automática de bienestar' : 'Mensaje de tu familia'}
      style={styles.card}
    >
      <View style={styles.heading}>
        <AppText accessibilityRole="header" style={styles.title} variant="title">
          {isAutomatic ? 'Revisión automática' : 'Mensaje de tu familia'}
        </AppText>
        <RiskPill level={request.riskLevel} />
      </View>
      <AppText style={styles.prompt}>{request.messagePrompt}</AppText>
      {error ? (
        <AppText accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </AppText>
      ) : null}
      <AppButton
        disabled={busy}
        loading={busy}
        onPress={() => void runAction(onTakePhotoOrVideo)}
        seniorFriendly
      >
        Tomar foto o video
      </AppButton>
      <AppButton
        disabled={busy}
        onPress={() => void runAction(onCallFamily)}
        seniorFriendly
        variant="secondary"
      >
        Llamar a mi familia
      </AppButton>
      <AppButton
        disabled={busy}
        onPress={onSendMessage}
        seniorFriendly
        variant="secondary"
      >
        Mandar un mensaje
      </AppButton>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 640,
    gap: spacing.md,
    padding: spacing.lg,
    borderColor: colors.primary,
    borderWidth: 2,
    borderRadius: 20,
  },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    fontSize: 26,
    flexShrink: 1,
  },
  error: {
    color: colors.danger,
  },
  prompt: {
    fontSize: 20,
    lineHeight: 29,
  },
});
