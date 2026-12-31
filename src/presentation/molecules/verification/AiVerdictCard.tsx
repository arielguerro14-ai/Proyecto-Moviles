import { StyleSheet, View } from 'react-native';
import type { CameraVerification } from '../../../domain/verification/entities/CameraVerification';
import { colors, spacing } from '../../theme/tokens';
import { AppButton } from '../../atoms/base/AppButton';
import { AppCard } from '../../atoms/base/AppCard';
import { AppText } from '../../atoms/base/AppText';

const verdictLabels: Record<CameraVerification['verdict'], string> = {
  bien: 'Todo parece estar bien',
  atencion: 'Se recomienda verificar',
  emergencia: 'Señales de emergencia',
};

const verdictColors: Record<CameraVerification['verdict'], string> = {
  bien: colors.success,
  atencion: colors.warning,
  emergencia: colors.danger,
};

export interface AiVerdictCardProps {
  readonly analysis: CameraVerification | null;
  readonly frameDiffPercent?: number | null;
  readonly onVideoCall: () => void;
  readonly onEscalateSos: () => void;
}

export function AiVerdictCard({
  analysis,
  frameDiffPercent,
  onEscalateSos,
  onVideoCall,
}: AiVerdictCardProps) {
  if (!analysis) {
    return (
      <AppCard accessibilityLabel="Resultado del análisis de cámara">
        <AppText accessibilityRole="header" variant="subtitle">Análisis de cámara</AppText>
        <AppText style={styles.muted}>
          Cuando la persona responda con foto o video, aquí aparecerá el resultado.
        </AppText>
      </AppCard>
    );
  }

  const color = verdictColors[analysis.verdict];
  const difference = frameDiffPercent ?? analysis.frameDiffPercent;

  return (
    <AppCard accessibilityLabel={`Resultado de IA: ${verdictLabels[analysis.verdict]}`}>
      <View style={[styles.verdictHeader, { borderLeftColor: color }]}>
        <AppText accessibilityRole="header" style={{ color }} variant="subtitle">
          {verdictLabels[analysis.verdict]}
        </AppText>
        <AppText style={styles.mono} variant="mono">
          {analysis.confidence}% conf.
        </AppText>
      </View>
      <AppText>{analysis.summary}</AppText>
      {difference !== null && difference !== undefined ? (
        <AppText style={styles.mono} variant="mono">Δ {difference.toFixed(1)}%</AppText>
      ) : null}
      {analysis.detectedChanges.length > 0 ? (
        <View>
          <AppText style={styles.listHeading} variant="subtitle">Cambios detectados</AppText>
          {analysis.detectedChanges.map((change, index) => (
            <AppText key={`${index}-${change}`}>• {change}</AppText>
          ))}
        </View>
      ) : (
        <AppText style={styles.muted}>No se reportaron cambios visibles.</AppText>
      )}
      <AppText>{analysis.recommendedAction}</AppText>
      <View style={styles.actions}>
        <AppButton onPress={onVideoCall} variant="secondary">Videollamar</AppButton>
        <AppButton onPress={onEscalateSos} variant="danger">Escalar SOS</AppButton>
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  verdictHeader: {
    gap: spacing.xs,
    paddingLeft: spacing.sm,
    borderLeftWidth: 4,
  },
  mono: {
    fontVariant: ['tabular-nums'],
  },
  listHeading: {
    marginBottom: spacing.xs,
  },
  muted: {
    color: colors.textMuted,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
